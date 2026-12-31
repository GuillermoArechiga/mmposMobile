import { useEffect, useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { Layers, Scissors } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { parseDecimal } from '@/shared/format/parseDecimal'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { queryKey } from '@/shared/query/queryState'
import { withOpacity } from '@/shared/theme/color'
import { paymentTileStyle } from '@/shared/theme/paymentTileStyle'
import { theme } from '@/shared/theme/theme'
import { Alert } from '@/shared/ui/Alert'
import { Badge } from '@/shared/ui/Badge'
import { Button } from '@/shared/ui/Button'
import { Chip } from '@/shared/ui/Chip'
import { SheetFooter, SheetModal } from '@/shared/ui/SheetModal'
import { CardGridSkeleton } from '@/shared/ui/Skeleton'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { methodsToCharge } from '../domain/payMethods'
import { changeFor, paidSoFar, quickCashAmounts, remainingDue, unitCount } from '../domain/orderRules'
import type { Order, PaymentMethod } from '../schemas'
import { posService } from '../services/posService'
import { useCustomerView } from '../store/useCustomerView'
import { SplitBill, SplitChoice, type SplitMode } from './SplitBill'

/** What the customer's screen says once everything is paid. */
export type Given = { total: number; received: number | null; change: number }
/** Saves one payment. Answers the order, or null when it was refused. */
export type Pay = (method: string, amount: number, given?: Given) => Promise<Order | null>
/** A way of paying with the words to show. */
export type Method = { code: string; label: string }

type Step = 'methods' | 'cash' | 'mix' | 'split' | SplitMode
type Props = {
  order: Order
  visible: boolean
  /** A bill can be split between people (restaurant). */
  splits: boolean
  start: 'methods' | 'split'
  onClose: () => void
  onPay: Pay
  busy: boolean
  failure: string | null
}

const TITLE: Record<Step, string> = {
  methods: 'pay.title',
  cash: 'pay.methods.CASH',
  mix: 'pay.mix',
  split: 'pay.splitBill',
  even: 'pay.even',
  byItem: 'pay.byItem',
  byAmount: 'pay.byAmount'
}

const cents = (n: number) => Math.round(n * 100) / 100

/** Charging an order (the desktop's PaymentModal and SplitBillModal). Stays open until the payments cover the total. */
export function PaymentSheet(props: Props) {
  return props.visible ? <OpenPayment key={props.order.id} {...props} /> : null
}

function OpenPayment({ order, splits, start, onClose, onPay, busy, failure }: Props) {
  const { t } = useTranslation('pos')
  const [step, setStep] = useState<Step>(start)
  const saved = useLiveQuery<PaymentMethod[]>({ cacheKey: queryKey('lan', 'paymentMethods'), fetcher: () => posService.paymentMethods() })
  const methods = saved.data ? methodsToCharge(saved.data, (code) => t(`pay.methods.${code}`, { defaultValue: code })) : null
  const due = remainingDue(order)
  const setPayment = useCustomerView((s) => s.setPayment)
  useEffect(() => {
    setPayment({ remaining: due, received: null, change: null })
    return () => setPayment(null)
  }, [setPayment, due])
  const splitting = step === 'split' || step === 'even' || step === 'byItem' || step === 'byAmount'
  const back = step === start ? undefined : () => setStep(step === 'even' || step === 'byItem' || step === 'byAmount' ? 'split' : 'methods')

  return (
    <SheetModal visible title={(step === 'cash' && methods?.find((m) => m.code === 'CASH')?.label) || t(TITLE[step])} onClose={onClose} onBack={back}>
      <Due order={order} due={due} />
      {failure ? <Alert message={failure} /> : null}
      {methods === null ? (
        <CardGridSkeleton count={4} height={112} />
      ) : methods.length === 0 ? (
        <Alert kind="warning" message={t('pay.noMethods')} />
      ) : splitting ? (
        <>
          {step === 'split' ? <SplitChoice onChoose={setStep} /> : null}
          {/* Stays while choosing how to split: who has already paid is not forgotten. */}
          <SplitBill mode={step === 'split' ? null : step} order={order} due={due} methods={methods} busy={busy} onPay={onPay} />
        </>
      ) : step === 'cash' ? (
        <Cash due={due} busy={busy} onPay={onPay} />
      ) : step === 'mix' ? (
        <Mix due={due} methods={methods} busy={busy} onPay={onPay} />
      ) : (
        <Methods methods={methods} due={due} splits={splits} busy={busy} onPay={onPay} onStep={setStep} />
      )}
    </SheetModal>
  )
}

/** What is owed, big, and why it is not the whole order. */
function Due({ order, due }: { order: Order; due: number }) {
  const { t } = useTranslation('pos')
  const format = useFormatters()
  const paid = paidSoFar(order)
  return (
    <View style={styles.due}>
      <Text variant="label">{t('pay.due').toUpperCase()}</Text>
      <Text style={styles.dueAmount} numberOfLines={1} adjustsFontSizeToFit>
        {format.money(due)}
      </Text>
      {paid > 0 ? (
        <Text variant="caption" tone="muted">
          {t('pay.paidOf', { paid: format.money(paid), total: format.money(order.total) })}
        </Text>
      ) : null}
      <View style={styles.badges}>
        <Badge label={t('ticket.items', { count: unitCount(order.items) })} />
        {order.discount > 0 ? <Badge tone="success" label={`${t('ticket.discount')} −${format.money(order.discount)}`} /> : null}
      </View>
    </View>
  )
}

function Methods({ methods, due, splits, busy, onPay, onStep }: { methods: Method[]; due: number; splits: boolean; busy: boolean; onPay: Pay; onStep: (step: Step) => void }) {
  const { t } = useTranslation('pos')
  return (
    <>
      <View style={styles.tiles}>
        {methods.map(({ code, label }) => {
          const { icon: Icon, color } = paymentTileStyle(code)
          return (
            <Pressable
              key={code}
              onPress={() => (code === 'CASH' ? onStep('cash') : void onPay(code, due))}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel={label}
              style={({ pressed }) => [styles.tile, pressed ? styles.pressed : null, busy ? styles.disabled : null]}
            >
              <View style={[styles.tileIcon, { backgroundColor: withOpacity(color, 0.1) }]}>
                <Icon size={24} color={color} />
              </View>
              <Text weight="semibold" numberOfLines={1}>
                {label}
              </Text>
            </Pressable>
          )
        })}
      </View>
      {methods.length > 1 || splits ? (
        <View style={styles.more}>
          {methods.length > 1 ? (
            <View style={styles.fill}>
              <Button variant="outline" icon={Layers} label={t('pay.mix')} disabled={busy} onPress={() => onStep('mix')} />
            </View>
          ) : null}
          {splits ? (
            <View style={styles.fill}>
              <Button variant="outline" icon={Scissors} label={t('pay.splitBill')} disabled={busy} onPress={() => onStep('split')} />
            </View>
          ) : null}
        </View>
      ) : null}
    </>
  )
}

function Cash({ due, busy, onPay }: { due: number; busy: boolean; onPay: Pay }) {
  const { t } = useTranslation('pos')
  const format = useFormatters()
  const [text, setText] = useState('')
  const received = parseDecimal(text)
  const enough = received !== null && received >= due
  const change = enough ? changeFor(received, due) : 0
  // The customer sees what they gave and their change as it is typed.
  const setPayment = useCustomerView((s) => s.setPayment)
  useEffect(() => {
    setPayment({ remaining: due, received: received || null, change: received ? change : null })
  }, [setPayment, due, received, change])
  return (
    <>
      <TextField big prefix={format.moneySymbol} label={t('pay.customerPays')} value={text} onChangeText={setText} keyboardType="decimal-pad" placeholder={due.toFixed(2)} autoFocus />
      <View style={styles.wrap}>
        {quickCashAmounts(due).map((amount) => (
          <Chip key={amount} label={format.money(amount)} selected={received === amount} onPress={() => setText(amount.toFixed(2))} />
        ))}
      </View>
      <SheetFooter>
        <Figure row label={t('pay.change')} value={format.money(change)} color={received === null || enough ? theme.color.success : theme.color.error} />
        <Button label={t('pay.confirm')} loading={busy} disabled={!enough} onPress={() => void onPay('CASH', due, { total: due, received, change })} />
      </SheetFooter>
    </>
  )
}

/** One total paid in several ways: each gets its part, and they must add up. */
function Mix({ due, methods, busy, onPay }: { due: number; methods: Method[]; busy: boolean; onPay: Pay }) {
  const { t } = useTranslation('pos')
  const format = useFormatters()
  const [texts, setTexts] = useState<Record<string, string>>({})
  const parts = methods.map(({ code }) => ({ code, amount: cents(parseDecimal(texts[code] ?? '') ?? 0) }))
  const left = cents(due - parts.reduce((sum, part) => sum + part.amount, 0))
  const type = (code: string, text: string) => setTexts((before) => ({ ...before, [code]: text }))
  const charge = async () => {
    for (const { code, amount } of parts.filter((part) => part.amount > 0)) {
      // One that is refused stops here: what was already paid is no longer owed nor asked for.
      if (!(await onPay(code, amount, { total: due, received: null, change: 0 }))) return
      type(code, '')
    }
  }
  return (
    <>
      <Figure label={t('pay.remaining')} value={format.money(Math.abs(left))} color={left > 0 ? theme.color.warning : left < 0 ? theme.color.error : theme.color.success} />
      {methods.map(({ code, label }) => {
        const { icon, color } = paymentTileStyle(code)
        const typed = parseDecimal(texts[code] ?? '') ?? 0
        return (
          <View key={code} style={styles.mixRow}>
            <View style={styles.fill}>
              <TextField icon={icon} label={label} value={texts[code] ?? ''} onChangeText={(text) => type(code, text)} keyboardType="decimal-pad" placeholder="0.00" />
            </View>
            <Pressable
              onPress={() => type(code, cents(typed + left).toFixed(2))}
              disabled={left <= 0}
              accessibilityRole="button"
              accessibilityLabel={`${label}: ${t('pay.fill')}`}
              style={({ pressed }) => [styles.fillLeft, { borderColor: withOpacity(color, 0.4) }, pressed ? styles.pressed : null, left <= 0 ? styles.disabled : null]}
            >
              <Text variant="caption" weight="semibold">
                +{format.money(Math.max(left, 0))}
              </Text>
            </Pressable>
          </View>
        )
      })}
      {left < 0 ? <Alert message={t('pay.over')} /> : null}
      <SheetFooter>
        <Button label={t('pay.confirm')} loading={busy} disabled={left !== 0} onPress={() => void charge()} />
      </SheetFooter>
    </>
  )
}

/** An amount that changes as one types, coloured by what it means. */
export function Figure({ label, value, color, row = false }: { label: string; value: string; color: string; /** Side by side, where there is little height. */ row?: boolean }) {
  return (
    <View style={[styles.figure, row ? styles.figureRow : null, { backgroundColor: withOpacity(color, 0.1) }]}>
      <Text variant="caption" tone="secondary">
        {label}
      </Text>
      <Text variant="title" style={[styles.figureValue, { color }]}>
        {value}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1, minWidth: 0 },
  due: { alignItems: 'center', gap: theme.space.xs },
  dueAmount: { fontFamily: theme.font.display, fontSize: 44, lineHeight: 52, letterSpacing: -1, fontVariant: ['tabular-nums'] },
  badges: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: theme.space.sm, paddingTop: theme.space.xs },
  // Two across; an odd one takes the whole last row.
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.space.md },
  tile: {
    flexGrow: 1,
    flexBasis: '45%',
    alignItems: 'center',
    gap: theme.space.md,
    padding: theme.space.lg,
    borderRadius: theme.radius.hero,
    borderWidth: theme.borderWidth,
    borderColor: theme.color.border,
    backgroundColor: theme.color.page
  },
  tileIcon: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  pressed: { borderColor: theme.color.primary, backgroundColor: theme.color.primaryTint },
  disabled: { opacity: theme.opacity.disabled },
  more: { flexDirection: 'row', gap: theme.space.md },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.space.sm },
  mixRow: { flexDirection: 'row', alignItems: 'flex-end', gap: theme.space.sm },
  fillLeft: { minHeight: theme.touch.minTarget, minWidth: 96, alignItems: 'center', justifyContent: 'center', paddingHorizontal: theme.space.md, borderRadius: theme.radius.field, borderWidth: theme.borderWidth },
  figure: { alignItems: 'center', gap: theme.space.xs, padding: theme.space.lg, borderRadius: theme.radius.box },
  figureRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: theme.space.sm },
  figureValue: { fontVariant: ['tabular-nums'] }
})
