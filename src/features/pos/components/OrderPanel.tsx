import { useEffect, useRef, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Ban, CheckCircle2, ChefHat, CreditCard, PauseCircle, Percent, Printer, Receipt } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { serverText } from '@/i18n/serverText'
import { userMessageKey, type AppError } from '@/shared/api/errors'
import { staffMay } from '@/shared/lan/staffPermissions'
import { useStaffSession } from '@/shared/lan/staffSession'
import { theme } from '@/shared/theme/theme'
import { Button } from '@/shared/ui/Button'
import { Text } from '@/shared/ui/Text'
import { areItemsLocked, remainingDue } from '../domain/orderRules'
import type { Order, OrderItem } from '../schemas'
import { posService } from '../services/posService'
import { useCustomerView } from '../store/useCustomerView'
import { CancelSheet, DiscountSheet, PaymentSheet } from './OrderSheets'
import { TicketLines, TicketTotals } from './Ticket'

type Run = (write: () => Promise<Order>) => Promise<Order | null>

type Props = {
  order: Order
  kind: 'restaurant' | 'retail'
  busy: boolean
  error: AppError | null
  run: Run
  /** The order left this screen: paid, held or canceled (the page goes back to tables / a new sale). */
  onDone: (why: 'paid' | 'held' | 'canceled') => void
  flash: (message: string) => void
  /** The payment sheet opened or closed. */
  onPaying?: (open: boolean) => void
}

/**
 * An order's ticket and everything that can happen to it, for both POS types: change lines, send to the kitchen,
 * hold, request / reprint the bill (restaurant), discount and cancel (managers), and charge. Receipts and pre-tickets
 * print on the main's printers (D19).
 */
export function OrderPanel({ order, kind, busy, error, run, onDone, flash, onPaying }: Props) {
  const { t } = useTranslation('pos')
  const [sheet, setSheet] = useState<'pay' | 'discount' | 'cancel' | null>(null)
  const openSheet = (next: typeof sheet) => {
    setSheet(next)
    onPaying?.(next === 'pay')
  }
  const staff = useStaffSession((s) => s.user)
  const mayDiscount = kind === 'restaurant' && staffMay(staff, 'discount')
  const mayCancel = staffMay(staff, 'cancelOrder')
  const locked = areItemsLocked(order.status, staffMay(staff, 'editBilled'))
  const hasLines = order.items.some((l) => l.isActive)
  const restaurant = kind === 'restaurant'
  const billing = order.status === 'BILLING'

  // A store's customer follows the sale; a table only sees its bill once it is asked for.
  const setCustomerOrder = useCustomerView((s) => s.setOrder)
  const customerSees = !restaurant || billing || sheet === 'pay'
  useEffect(() => setCustomerOrder(customerSees ? order : null), [setCustomerOrder, customerSees, order])
  useEffect(() => () => setCustomerOrder(null), [setCustomerOrder])

  const quantity = (line: OrderItem, next: number) => void run(() => posService.setQuantity(order.id, line.id, next))
  const remove = (line: OrderItem) => void run(() => posService.removeLine(line.id))

  async function kitchen() {
    const next = await run(() => posService.setStatus(order.id, 'IN_PROGRESS'))
    if (!next) return
    void posService.printKitchen(order.id).catch(() => {})
    flash(t('toast.kitchen'))
  }
  async function hold() {
    if (await run(() => posService.setStatus(order.id, 'SERVED'))) {
      flash(t('toast.held'))
      onDone('held')
    }
  }
  async function bill() {
    if (await run(() => posService.requestBill(order.id))) flash(t('toast.bill'))
  }
  async function pay(method: string, amount: number) {
    const given = useCustomerView.getState().payment
    const next = await run(() => posService.addPayment(order.id, method, amount))
    if (!next) return
    if (next.status === 'PAID' || remainingDue(next) <= 0) {
      openSheet(null)
      useCustomerView.getState().markPaid({ total: amount, received: given?.received ?? null, change: given?.change ?? 0 })
      void posService.printReceipt(order.id).catch(() => {})
      flash(t('toast.paid'))
      onDone('paid')
    }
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
      {locked ? (
        <View style={styles.banner}>
          <Text variant="caption" tone="error">
            {t('ticket.locked')}
          </Text>
        </View>
      ) : null}
      <TicketLines order={order} locked={locked} busy={busy} onQuantity={quantity} onRemove={remove} />
      {hasLines ? <TicketTotals order={order} /> : null}
      {error ? (
        <Text variant="caption" tone="error">
          {serverText(error.serverMessage) ?? t(userMessageKey(error))}
        </Text>
      ) : null}

      {hasLines ? (
        <View style={styles.actions}>
          {/* Nothing is owed (a full discount): a payment of nothing closes it, as on the computer. */}
          {!staffMay(staff, 'charge') ? null : remainingDue(order) > 0 ? (
            <Button icon={CreditCard} label={t('actions.charge')} onPress={() => openSheet('pay')} disabled={busy} />
          ) : (
            <Button icon={CheckCircle2} label={t('actions.closeOrder')} onPress={() => void pay('CASH', 0)} disabled={busy} />
          )}
          <View style={styles.row}>
            {restaurant && !billing ? (
              <View style={styles.cell}>
                <Button variant="outline" size="sm" icon={ChefHat} label={t('actions.kitchen')} onPress={() => void kitchen()} disabled={busy} />
              </View>
            ) : null}
            {!billing ? (
              <View style={styles.cell}>
                <Button variant="outline" size="sm" icon={PauseCircle} label={t('actions.hold')} onPress={() => void hold()} disabled={busy} />
              </View>
            ) : null}
            {restaurant ? (
              <View style={styles.cell}>
                {billing ? (
                  <Button variant="outline" size="sm" icon={Printer} label={t('actions.reprintBill')} onPress={() => void posService.printPreTicket(order.id).catch(() => {})} disabled={busy} />
                ) : (
                  <Button variant="outline" size="sm" icon={Receipt} label={t('actions.bill')} onPress={() => void bill()} disabled={busy} />
                )}
              </View>
            ) : null}
          </View>
          {mayDiscount || mayCancel ? (
            <View style={styles.row}>
              {mayDiscount ? (
                <View style={styles.cell}>
                  <Button variant="ghost" size="sm" icon={Percent} label={t('actions.discount')} onPress={() => openSheet('discount')} disabled={busy} />
                </View>
              ) : null}
              {mayCancel ? (
                <View style={styles.cell}>
                  <Button variant="ghost" size="sm" icon={Ban} label={t('actions.cancel')} onPress={() => openSheet('cancel')} disabled={busy} />
                </View>
              ) : null}
            </View>
          ) : null}
        </View>
      ) : null}

      <PaymentSheet order={order} visible={sheet === 'pay'} onClose={() => openSheet(null)} onPay={(m, a) => void pay(m, a)} busy={busy} />
      <DiscountSheet order={order} visible={sheet === 'discount'} onClose={() => openSheet(null)} onApply={(a) => void discount(a)} busy={busy} />
      <CancelSheet visible={sheet === 'cancel'} onClose={() => openSheet(null)} onConfirm={(r) => void cancel(r)} busy={busy} />
    </View>
  )
}

/** A short confirmation line at the top of the POS ("Sent to the kitchen", "Paid"). */
export function useFlash(ms = 2200) {
  const [message, setMessage] = useState<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
    },
    []
  )
  const flash = (text: string) => {
    if (timer.current) clearTimeout(timer.current)
    setMessage(text)
    timer.current = setTimeout(() => setMessage(null), ms)
  }
  const node = message ? (
    <View style={styles.flashWrap} pointerEvents="none">
      <View style={styles.flash} accessibilityLiveRegion="polite">
        <Text weight="semibold" style={styles.flashText}>
          {message}
        </Text>
      </View>
    </View>
  ) : null
  return { flash, node }
}

const styles = StyleSheet.create({
  wrap: { gap: theme.space.lg },
  banner: {
    padding: theme.space.md,
    borderRadius: theme.radius.box,
    backgroundColor: theme.color.errorTint
  },
  actions: { gap: theme.space.sm },
  row: { flexDirection: 'row', gap: theme.space.sm },
  cell: { flex: 1 },
  // Full width on a phone; on a tablet a centred, readable banner instead of one stretched across the screen.
  flashWrap: { position: 'absolute', top: theme.space.sm, left: 0, right: 0, zIndex: 10, alignItems: 'center', paddingHorizontal: theme.gutter },
  flash: {
    width: '100%',
    maxWidth: 520,
    padding: theme.space.md,
    borderRadius: theme.radius.box,
    backgroundColor: theme.color.primary
  },
  flashText: { color: theme.color.on.primary, textAlign: 'center' }
})
