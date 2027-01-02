import { useEffect, useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { Ban, CheckCircle2, Clock, CreditCard, HandPlatter, Lock, Printer, Receipt, Scissors, Tag, UtensilsCrossed, type LucideIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { type AppError } from '@/shared/api/errors'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { staffMay } from '@/shared/lan/staffPermissions'
import { useStaffSession } from '@/shared/lan/staffSession'
import { withOpacity } from '@/shared/theme/color'
import { theme } from '@/shared/theme/theme'
import { Alert } from '@/shared/ui/Alert'
import { Button } from '@/shared/ui/Button'
import { SheetModal } from '@/shared/ui/SheetModal'
import { Text } from '@/shared/ui/Text'
import { toneColors, type Tone } from '@/shared/ui/tone'
import { useErrorText } from '@/shared/hooks/useErrorText'
import { areItemsLocked, orderNumber, remainingDue } from '../domain/orderRules'
import type { Order, OrderItem } from '../schemas'
import { posService } from '../services/posService'
import { useCustomerView } from '../store/useCustomerView'
import type { Flash } from './Flash'
import { CancelSheet, DiscountSheet } from './OrderSheets'
import type { Pay } from '../domain/charging'
import { PaymentSheet } from './PaymentSheet'
import { TicketLines, TicketTotals } from './Ticket'

type Run = (write: () => Promise<Order>) => Promise<Order | null>

type Props = {
  order: Order
  kind: 'restaurant' | 'retail'
  tableName?: string
  busy: boolean
  error: AppError | null
  run: Run
  /** The order left this screen: paid, held or canceled (the page goes back to tables / a new sale). */
  onDone: (why: 'paid' | 'held' | 'canceled') => void
  flash: Flash
  /** The payment sheet opened or closed. */
  onPaying?: (open: boolean) => void
}

/**
 * An order's ticket and everything that can happen to it (the desktop's OrderSummary and the retail footer): change
 * lines, hold, send to the kitchen, split, discount, request or reprint the bill, charge and cancel. Receipts and bills
 * print on the main's printers (D19).
 */
export function OrderPanel({ order, kind, tableName, busy, error, run, onDone, flash, onPaying }: Props) {
  const errorText = useErrorText()
  const { t } = useTranslation('pos')
  const format = useFormatters()
  const [sheet, setSheet] = useState<'pay' | 'split' | 'discount' | 'bill' | 'cancel' | null>(null)
  // The kitchen printers that did not print, by name.
  const [unprinted, setUnprinted] = useState<string | null>(null)
  const openSheet = (next: typeof sheet) => {
    setSheet(next)
    onPaying?.(next === 'pay' || next === 'split')
  }
  const staff = useStaffSession((s) => s.user)
  const restaurant = kind === 'restaurant'
  const mayCharge = staffMay(staff, 'charge')
  const mayDiscount = restaurant && staffMay(staff, 'discount')
  const mayCancel = staffMay(staff, 'cancelOrder')
  const mayEditBilled = staffMay(staff, 'editBilled')
  const locked = areItemsLocked(order.status, mayEditBilled)
  const lines = order.items.filter((l) => l.isActive)
  // One ready line has its own button; for several, one that takes them all.
  const readyLines = order.kitchen?.lines.filter((l) => l.ready > 0).length ?? 0
  const billing = order.status === 'BILLING'
  const paying = sheet === 'pay' || sheet === 'split'
  const failure = errorText(error)
  const due = remainingDue(order)

  // A store's customer follows the sale; a table only sees its bill once it is asked for.
  const setCustomerOrder = useCustomerView((s) => s.setOrder)
  const customerSees = !restaurant || billing || paying
  useEffect(() => setCustomerOrder(customerSees ? order : null), [setCustomerOrder, customerSees, order])
  useEffect(() => () => setCustomerOrder(null), [setCustomerOrder])

  const quantity = (line: OrderItem, next: number) => void run(() => posService.setQuantity(order.id, line.id, next))
  const remove = (line: OrderItem) => void run(() => posService.removeLine(line.id))

  async function kitchen() {
    setUnprinted(null)
    const next = await run(() => posService.setStatus(order.id, 'IN_PROGRESS'))
    if (!next) return
    flash(t('toast.kitchen'), 'kitchen')
    const printed = await posService.printKitchen(order.id).catch(() => null)
    setUnprinted(printed?.failed.join(', ') || null)
  }
  async function hold() {
    if (await run(() => posService.setStatus(order.id, 'SERVED'))) {
      flash(t('toast.held'), 'held')
      onDone('held')
    }
  }
  async function bill() {
    const asked = await run(() => posService.requestBill(order.id))
    openSheet(null)
    if (asked) flash(t('toast.bill'), 'bill')
  }
  async function reprint() {
    try {
      await posService.printPreTicket(order.id)
      flash(t('toast.reprinted'), 'bill')
    } catch {
      // What did not print says so itself (PrintNotice).
    }
  }
  const pay: Pay = async (method, amount, given) => {
    const next = await run(() => posService.addPayment(order.id, method, amount))
    if (next && (next.status === 'PAID' || remainingDue(next) <= 0)) {
      openSheet(null)
      useCustomerView.getState().markPaid(given ?? { total: amount, received: null, change: 0 })
      void posService.printReceipt(order.id).catch(() => {})
      flash(t('toast.paid'), 'paid')
      onDone('paid')
    }
    return next
  }
  async function discount(amount: number) {
    if (await run(() => posService.applyDiscount(order.id, amount))) openSheet(null)
  }
  async function cancel(reason: string) {
    if (await run(() => posService.setStatus(order.id, 'CANCELED', reason))) {
      openSheet(null)
      flash(t('toast.canceled'))
      onDone('canceled')
    }
  }

  return (
    <View style={styles.wrap}>
      {billing ? <BillBanner mayEdit={mayEditBilled} /> : null}
      <TicketLines order={order} locked={locked} busy={busy} withStock={!restaurant} onQuantity={quantity} onRemove={remove} onDeliver={restaurant ? (line) => void run(() => posService.deliver(order.id, line.id)) : undefined} />
      {restaurant && readyLines > 1 ? (
        <Button variant="outline" icon={HandPlatter} label={t('tables.kitchen.deliverAll', { total: order.kitchen?.ready })} disabled={busy} onPress={() => void run(() => posService.deliver(order.id, null))} />
      ) : null}
      {unprinted ? <Alert kind="warning" message={t('toast.kitchenNotPrinted', { printers: unprinted })} /> : null}
      {failure && sheet === null ? (
        <Text variant="caption" tone="error">
          {failure}
        </Text>
      ) : null}

      {lines.length ? (
        <>
          {restaurant && !billing ? (
            <View style={styles.row}>
              <Tool icon={Clock} tone="warning" label={t('actions.hold')} disabled={busy} onPress={() => void hold()} />
              <Tool icon={UtensilsCrossed} tone="primary" label={t('actions.kitchen')} disabled={busy} onPress={() => void kitchen()} />
              <Tool icon={Scissors} label={t('actions.split')} disabled={busy || !mayCharge || due <= 0} onPress={() => openSheet('split')} />
              {mayDiscount ? <Tool icon={Tag} tone={order.discount > 0 ? 'success' : 'neutral'} label={t('actions.discount')} disabled={busy} onPress={() => openSheet('discount')} /> : null}
            </View>
          ) : null}

          <TicketTotals order={order} />

          <View style={styles.actions}>
            {/* Nothing is owed (a full discount): a payment of nothing closes it, as on the computer. */}
            {due > 0 ? (
              <Button icon={CreditCard} label={t(billing ? 'actions.payAmount' : 'actions.chargeAmount', { amount: format.money(due) })} onPress={() => openSheet('pay')} disabled={busy || !mayCharge} />
            ) : (
              <Button icon={CheckCircle2} label={t('actions.closeOrder')} onPress={() => void pay('CASH', 0)} disabled={busy || !mayCharge} />
            )}
            {mayCharge ? null : (
              <Text variant="caption" tone="muted" style={styles.center}>
                {t('actions.cannotCharge')}
              </Text>
            )}
            {!restaurant ? (
              <Button variant="outline" icon={Clock} label={t('actions.hold')} onPress={() => void hold()} disabled={busy} />
            ) : billing ? (
              <Button variant="outline" icon={Printer} label={t('actions.reprintBill')} onPress={() => void reprint()} disabled={busy} />
            ) : (
              <Button variant="outline" icon={Receipt} label={t('actions.bill')} onPress={() => openSheet('bill')} disabled={busy} />
            )}
            {mayCancel ? <Button variant="dangerSoft" icon={Ban} label={t('actions.cancel')} onPress={() => openSheet('cancel')} disabled={busy} /> : null}
          </View>
        </>
      ) : null}

      <PaymentSheet order={order} visible={paying} splits={restaurant} start={sheet === 'split' ? 'split' : 'methods'} onClose={() => openSheet(null)} onPay={pay} busy={busy} failure={failure} />
      <DiscountSheet order={order} visible={sheet === 'discount'} onClose={() => openSheet(null)} onApply={(a) => void discount(a)} busy={busy} failure={failure} />
      <CancelSheet
        order={{ number: orderNumber(order), tableName: tableName ?? null, itemCount: lines.length, total: order.total }}
        visible={sheet === 'cancel'}
        failure={failure}
        onClose={() => openSheet(null)}
        onConfirm={(r) => void cancel(r)}
        busy={busy}
      />
      <SheetModal visible={sheet === 'bill'} title={t('bill.title')} onClose={() => openSheet(null)}>
        <Text tone="secondary">{t('bill.body')}</Text>
        <View style={styles.row}>
          <View style={styles.fill}>
            <Button variant="ghost" label={t('common:cancel')} disabled={busy} onPress={() => openSheet(null)} />
          </View>
          <View style={styles.fill}>
            <Button icon={Receipt} label={t('actions.bill')} loading={busy} onPress={() => void bill()} />
          </View>
        </View>
      </SheetModal>
    </View>
  )
}

/** The bill is on the table: only who may change it still can. */
function BillBanner({ mayEdit }: { mayEdit: boolean }) {
  const { t } = useTranslation('pos')
  const { fg, bg } = toneColors(mayEdit ? 'warning' : 'error')
  return (
    <View style={[styles.banner, { backgroundColor: bg, borderColor: withOpacity(fg, 0.2) }]}>
      <Lock size={16} color={fg} />
      <View style={styles.fill}>
        <Text variant="caption" weight="semibold" style={{ color: fg }}>
          {t('ticket.readyToPay')}
        </Text>
        {mayEdit ? null : (
          <Text variant="caption" style={{ color: fg }}>
            {t('ticket.locked')}
          </Text>
        )}
      </View>
    </View>
  )
}

/** One of the four things to do with an open table: an icon as on the desktop, with its name under it (no hover here). */
function Tool({ icon: Icon, label, tone = 'neutral', disabled, onPress }: { icon: LucideIcon; label: string; tone?: Tone; disabled: boolean; onPress: () => void }) {
  const { fg, bg } = toneColors(tone)
  const plain = tone === 'neutral'
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.tool,
        plain ? { borderColor: withOpacity(theme.color.text, 0.2) } : { backgroundColor: bg, borderColor: withOpacity(fg, 0.3) },
        pressed ? styles.pressed : null,
        disabled ? styles.disabled : null
      ]}
    >
      <Icon size={20} color={plain ? theme.color.text : fg} />
      <Text variant="label" numberOfLines={1} adjustsFontSizeToFit style={{ color: plain ? theme.color.text : fg }}>
        {label}
      </Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  wrap: { gap: theme.space.lg },
  fill: { flex: 1, minWidth: 0 },
  center: { textAlign: 'center' },
  banner: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md, padding: theme.space.md, borderRadius: theme.radius.box, borderWidth: theme.borderWidth },
  actions: { gap: theme.space.sm },
  row: { flexDirection: 'row', gap: theme.space.sm },
  tool: { flex: 1, minWidth: 0, minHeight: 60, alignItems: 'center', justifyContent: 'center', gap: theme.space.xs, paddingHorizontal: theme.space.xs, borderRadius: theme.radius.box, borderWidth: theme.borderWidth },
  pressed: { opacity: 0.7 },
  disabled: { opacity: theme.opacity.disabled }
})
