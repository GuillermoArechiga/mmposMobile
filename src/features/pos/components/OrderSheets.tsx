import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { parseDecimal } from '@/shared/format/parseDecimal'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { theme } from '@/shared/theme/theme'
import { Alert } from '@/shared/ui/Alert'
import { Badge } from '@/shared/ui/Badge'
import { Button } from '@/shared/ui/Button'
import { KeyValue } from '@/shared/ui/KeyValue'
import { Chip } from '@/shared/ui/Chip'
import { SegmentedControl } from '@/shared/ui/SegmentedControl'
import { SheetModal } from '@/shared/ui/SheetModal'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { isCancelReasonValid, MIN_CANCEL_REASON } from '../domain/orderRules'
import type { Order } from '../schemas'

const cents = (n: number) => Math.round(n * 100) / 100

const PERCENTS = [5, 10, 15, 20]

/** Percent or amount (managers only); the main stores an absolute amount, 0 removes it. */
export function DiscountSheet({ order, visible, onClose, onApply, busy, failure }: { order: Order; visible: boolean; onClose: () => void; onApply: (amount: number) => void; busy: boolean; failure?: string | null }) {
  const { t } = useTranslation('pos')
  return (
    <SheetModal visible={visible} title={t('discount.title')} onClose={onClose}>
      {visible ? <DiscountForm order={order} onApply={onApply} busy={busy} failure={failure} /> : null}
    </SheetModal>
  )
}

function DiscountForm({ order, onApply, busy, failure }: { order: Order; onApply: (amount: number) => void; busy: boolean; failure?: string | null }) {
  const { t } = useTranslation('pos')
  const format = useFormatters()
  const [mode, setMode] = useState<'percent' | 'amount'>('percent')
  const [text, setText] = useState('')
  const base = cents(order.subtotal + order.tax)
  const value = parseDecimal(text) ?? 0
  // Never more than the order itself.
  const amount = Math.min(cents(mode === 'percent' ? (base * value) / 100 : value), base)
  return (
    <>
      <View style={styles.due}>
        <Text variant="label">{t('ticket.total').toUpperCase()}</Text>
        <Text variant="display">{format.money(base)}</Text>
        {order.discount > 0 ? <Badge tone="success" label={`−${format.money(order.discount)} → ${format.money(Math.max(0, base - order.discount))}`} /> : null}
      </View>
      <SegmentedControl
        options={[
          { value: 'percent', label: t('discount.percent') },
          { value: 'amount', label: t('discount.amount') }
        ]}
        value={mode}
        onChange={setMode}
      />
      <TextField
        big
        prefix={mode === 'percent' ? '%' : format.moneySymbol}
        value={text}
        onChangeText={setText}
        keyboardType="decimal-pad"
        placeholder={mode === 'percent' ? '10' : '5.00'}
        accessibilityLabel={t('discount.title')}
        autoFocus
      />
      {mode === 'percent' ? (
        <View style={styles.wrap}>
          {PERCENTS.map((percent) => (
            <Chip key={percent} label={`${percent}%`} selected={value === percent} onPress={() => setText(String(percent))} />
          ))}
        </View>
      ) : null}
      {amount > 0 ? (
        <View style={styles.after}>
          <Text variant="caption" tone="secondary">
            {t('discount.after')}
          </Text>
          <Text variant="title" tone="primary">
            {format.money(base - amount)}
          </Text>
          <Text variant="caption" tone="muted">
            −{format.money(amount)}
          </Text>
        </View>
      ) : null}
      {failure ? <Alert message={failure} /> : null}
      <Button label={t('discount.apply')} loading={busy} disabled={amount <= 0} onPress={() => onApply(amount)} />
      {order.discount > 0 ? <Button variant="dangerSoft" label={t('discount.remove')} onPress={() => onApply(0)} disabled={busy} /> : null}
    </>
  )
}

type CancelSheetProps = {
  visible: boolean
  /** Which one, when it is not the one on screen. */
  order?: { number: string; tableName: string | null; itemCount: number; total: number }
  failure?: string | null
  onClose: () => void
  onConfirm: (reason: string) => void
  busy: boolean
}

/** Cancel the whole order with a reason (managers only; the main reverses stock and refuses paid orders). */
export function CancelSheet({ visible, onClose, ...form }: CancelSheetProps) {
  const { t } = useTranslation('pos')
  return (
    <SheetModal visible={visible} title={t('cancel.title')} onClose={onClose}>
      {visible ? <CancelForm {...form} onClose={onClose} /> : null}
    </SheetModal>
  )
}

/** The same inside a sheet that is already open: a second one cannot open over it while it closes. */
export function CancelForm({ order, failure, onClose, onConfirm, busy }: Omit<CancelSheetProps, 'visible'>) {
  const { t } = useTranslation('pos')
  const { money } = useFormatters()
  const [reason, setReason] = useState('')
  const typed = reason.trim().length
  return (
    <>
      <Text variant="caption" tone="muted">
        {t('cancel.subtitle')}
      </Text>
      {order ? (
        <View style={styles.summary}>
          <KeyValue label={t('cancel.order')} value={`#${order.number}`} />
          {order.tableName ? <KeyValue label={t('cancel.table')} value={order.tableName} /> : null}
          <KeyValue label={t('cancel.items')} value={String(order.itemCount)} />
          <KeyValue total label={t('cancel.total')} value={money(order.total)} valueColor={theme.color.error} />
        </View>
      ) : null}
      <TextField label={`${t('cancel.reason')} *`} placeholder={t('cancel.reasonPlaceholder')} hint={t('cancel.reasonCount', { typed, min: MIN_CANCEL_REASON })} value={reason} onChangeText={setReason} multiline autoFocus />
      {failure ? <Alert message={failure} /> : null}
      <View style={styles.cancelButtons}>
        <View style={styles.cancelButton}>
          <Button variant="ghost" label={t('cancel.keep')} onPress={onClose} disabled={busy} />
        </View>
        <View style={styles.cancelButton}>
          <Button variant="danger" label={t('cancel.confirm')} loading={busy} disabled={!isCancelReasonValid(reason)} onPress={() => onConfirm(reason.trim())} />
        </View>
      </View>
    </>
  )
}

const styles = StyleSheet.create({
  summary: { paddingHorizontal: theme.space.lg, paddingVertical: theme.space.md, borderRadius: theme.radius.card, borderWidth: theme.borderWidth, borderColor: theme.color.border, backgroundColor: theme.color.page },
  cancelButtons: { flexDirection: 'row', gap: theme.space.md },
  cancelButton: { flex: 1 },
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
  after: { alignItems: 'center', gap: theme.space.xs, padding: theme.space.md, borderRadius: theme.radius.box, backgroundColor: theme.color.primaryTint }
})
