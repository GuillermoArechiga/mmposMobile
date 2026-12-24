import { useEffect, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { parseDecimal } from '@/shared/format/parseDecimal'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { queryKey } from '@/shared/query/queryState'
import { theme } from '@/shared/theme/theme'
import { Button } from '@/shared/ui/Button'
import { Chip } from '@/shared/ui/Chip'
import { SegmentedControl } from '@/shared/ui/SegmentedControl'
import { SheetModal } from '@/shared/ui/SheetModal'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { changeFor, evenShares, isCancelReasonValid, paidSoFar, quickCashAmounts, remainingDue } from '../domain/orderRules'
import type { Order, PaymentMethod } from '../schemas'
import { posService } from '../services/posService'
import { useCustomerView } from '../store/useCustomerView'

const cents = (n: number) => Math.round(n * 100) / 100

/**
 * Charge an order (the desktop's PaymentModal): pick a method, charge what is due or a part of it (split by parts or
 * any amount; each part is one payment, which also covers mixed methods). Cash shows quick bills and the change. The
 * main marks the order PAID once the payments cover the total; `onPayment` gets each answer.
 */
export function PaymentSheet({ order, visible, onClose, onPay, busy }: { order: Order; visible: boolean; onClose: () => void; onPay: (method: string, amount: number) => void; busy: boolean }) {
  const { t } = useTranslation('pos')
  return (
    <SheetModal visible={visible} title={t('pay.title')} onClose={onClose}>
      {visible ? <PaymentForm key={`${order.id}:${order.payments.length}`} order={order} onPay={onPay} busy={busy} /> : null}
    </SheetModal>
  )
}

function PaymentForm({ order, onPay, busy }: { order: Order; onPay: (method: string, amount: number) => void; busy: boolean }) {
  const { t } = useTranslation('pos')
  const format = useFormatters()
  const methods = useLiveQuery<PaymentMethod[]>({
    cacheKey: queryKey('lan', 'paymentMethods'),
    fetcher: () => posService.paymentMethods()
  })
  const enabled = (methods.data ?? []).filter((m) => m.isEnabled)
  const due = remainingDue(order)
  const [method, setMethod] = useState<string>('CASH')
  const [amountText, setAmountText] = useState(String(due))
  const [tenderedText, setTenderedText] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const amount = parseDecimal(amountText)
  const amountValid = amount !== null && amount > 0 && amount <= due + 0.001
  const tendered = parseDecimal(tenderedText)
  const isCash = method === 'CASH'
  const tenderedValid = !isCash || !tenderedText.trim() || (tendered !== null && amount !== null && tendered >= amount)
  // The customer sees what they gave and their change as it is typed.
  const received = isCash && tenderedText.trim() !== '' ? tendered : null
  const change = received !== null && amount !== null && received >= amount ? changeFor(received, amount) : null
  const setPayment = useCustomerView((s) => s.setPayment)
  useEffect(() => {
    setPayment({ remaining: amount ?? due, received, change })
  }, [setPayment, amount, due, received, change])
  useEffect(() => () => setPayment(null), [setPayment])
  const label = (code: string, fallback: string | null) => t(`pay.methods.${code}`, { defaultValue: fallback ?? code })

  return (
    <>
      <View style={styles.due}>
        <Text tone="secondary">{t('pay.due')}</Text>
        <Text variant="display">{format.money(due)}</Text>
        {paidSoFar(order) > 0 ? (
          <Text variant="caption" tone="muted">
            {t('pay.paidOf', {
              paid: format.money(paidSoFar(order)),
              total: format.money(order.total)
            })}
          </Text>
        ) : null}
      </View>

      <View style={styles.wrap}>
        {(enabled.length ? enabled : [{ code: 'CASH', label: null, isEnabled: true }]).map((m) => (
          <Chip key={m.code} label={label(m.code, m.label)} selected={method === m.code} onPress={() => setMethod(m.code)} />
        ))}
      </View>

      <TextField label={t('pay.amount')} value={amountText} onChangeText={setAmountText} keyboardType="decimal-pad" error={submitted && !amountValid ? t('pay.amountInvalid') : null} />
      <View style={styles.wrap}>
        <Text variant="caption" tone="muted">
          {t('pay.split')}
        </Text>
        {[2, 3, 4].map((n) => (
          <Chip key={n} label={t('pay.ways', { count: n })} onPress={() => setAmountText(String(evenShares(due, n)[0] ?? due))} />
        ))}
      </View>

      {isCash ? (
        <>
          <TextField
            label={t('pay.tendered')}
            value={tenderedText}
            onChangeText={setTenderedText}
            keyboardType="decimal-pad"
            placeholder={format.money(amount ?? due)}
            error={submitted && !tenderedValid ? t('pay.tenderedShort') : null}
          />
          <View style={styles.wrap}>
            {quickCashAmounts(amount ?? due).map((v) => (
              <Chip key={v} label={format.money(v)} selected={tendered === v} onPress={() => setTenderedText(String(v))} />
            ))}
          </View>
          {tendered !== null && amount !== null && tendered >= amount ? (
            <View style={styles.change}>
              <Text tone="secondary">{t('pay.change')}</Text>
              <Text variant="money">{format.money(changeFor(tendered, amount))}</Text>
            </View>
          ) : null}
        </>
      ) : null}

      <Button
        label={t('pay.charge', { amount: format.money(amount ?? 0) })}
        loading={busy}
        onPress={() => {
          setSubmitted(true)
          if (amountValid && tenderedValid && amount !== null) onPay(method, cents(Math.min(amount, due)))
        }}
      />
    </>
  )
}

/** Percent or amount (managers only); the main stores an absolute amount, 0 removes it. */
export function DiscountSheet({ order, visible, onClose, onApply, busy }: { order: Order; visible: boolean; onClose: () => void; onApply: (amount: number) => void; busy: boolean }) {
  const { t } = useTranslation('pos')
  const format = useFormatters()
  const [mode, setMode] = useState<'percent' | 'amount'>('percent')
  const [text, setText] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const base = order.subtotal + order.tax
  const value = parseDecimal(text)
  const amount = value === null ? null : cents(mode === 'percent' ? (base * value) / 100 : value)
  const valid = amount !== null && amount > 0 && amount <= base && (mode === 'amount' || (value ?? 0) <= 100)
  return (
    <SheetModal visible={visible} title={t('discount.title')} onClose={onClose}>
      <SegmentedControl
        options={[
          { value: 'percent', label: t('discount.percent') },
          { value: 'amount', label: t('discount.amount') }
        ]}
        value={mode}
        onChange={setMode}
      />
      <TextField
        value={text}
        onChangeText={setText}
        keyboardType="decimal-pad"
        placeholder={mode === 'percent' ? '10' : '0.00'}
        accessibilityLabel={t('discount.title')}
        error={submitted && !valid ? t('discount.invalid') : null}
      />
      {valid && amount !== null ? <Text weight="semibold">− {format.money(amount)}</Text> : null}
      <Button
        label={t('discount.apply')}
        loading={busy}
        onPress={() => {
          setSubmitted(true)
          if (valid && amount !== null) onApply(amount)
        }}
      />
      {order.discount > 0 ? <Button variant="ghost" label={t('discount.remove')} onPress={() => onApply(0)} disabled={busy} /> : null}
    </SheetModal>
  )
}

/** Cancel the whole order with a reason (managers only; the main reverses stock and refuses paid orders). */
export function CancelSheet({ visible, onClose, onConfirm, busy }: { visible: boolean; onClose: () => void; onConfirm: (reason: string) => void; busy: boolean }) {
  const { t } = useTranslation('pos')
  const [reason, setReason] = useState('')
  const [submitted, setSubmitted] = useState(false)
  return (
    <SheetModal visible={visible} title={t('cancel.title')} onClose={onClose}>
      <TextField
        label={t('cancel.reason')}
        hint={t('cancel.reasonHint')}
        value={reason}
        onChangeText={setReason}
        multiline
        autoFocus
        error={submitted && !isCancelReasonValid(reason) ? t('cancel.reasonHint') : null}
      />
      <Button
        variant="dangerSoft"
        label={t('cancel.confirm')}
        loading={busy}
        onPress={() => {
          setSubmitted(true)
          if (isCancelReasonValid(reason)) onConfirm(reason.trim())
        }}
      />
      <Button variant="ghost" label={t('cancel.keep')} onPress={onClose} disabled={busy} />
    </SheetModal>
  )
}

const styles = StyleSheet.create({
  due: {
    alignItems: 'center',
    gap: theme.space.xs,
    paddingVertical: theme.space.sm
  },
  wrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: theme.space.sm
  },
  change: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: theme.space.md,
    borderRadius: theme.radius.box,
    backgroundColor: theme.color.primaryTint
  }
})
