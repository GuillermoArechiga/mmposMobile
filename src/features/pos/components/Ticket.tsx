import { StyleSheet, View } from 'react-native'
import { Minus, Plus, Trash2 } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { theme } from '@/shared/theme/theme'
import { EmptyNote } from '@/shared/ui/EmptyNote'
import { IconButton } from '@/shared/ui/IconButton'
import { Text } from '@/shared/ui/Text'
import { lineTotal, paidSoFar, remainingDue } from '../domain/orderRules'
import type { Order, OrderItem } from '../schemas'

/** The order's lines: name, variation and modifiers, quantity steppers (weighed lines only remove), line total. */
export function TicketLines({
  order,
  locked,
  busy,
  onQuantity,
  onRemove
}: {
  order: Order
  locked: boolean
  busy: boolean
  onQuantity: (line: OrderItem, quantity: number) => void
  onRemove: (line: OrderItem) => void
}) {
  const { t } = useTranslation('pos')
  const format = useFormatters()
  const lines = order.items.filter((l) => l.isActive)
  if (lines.length === 0) return <EmptyNote>{t('ticket.empty')}</EmptyNote>
  return (
    <View style={styles.lines}>
      {lines.map((line) => (
        <View key={line.id} style={styles.line}>
          <View style={styles.flex}>
            <Text weight="semibold" numberOfLines={2}>
              {line.name ?? '—'}
              {line.variationName ? <Text tone="secondary"> · {line.variationName}</Text> : null}
            </Text>
            {line.modifiers.length > 0 ? (
              <Text variant="caption" tone="muted" numberOfLines={2}>
                {line.modifiers.map((m) => `+ ${m.name ?? ''}`).join('   ')}
              </Text>
            ) : null}
            <Text variant="caption" tone="secondary">
              {line.soldByWeight ? `${line.quantity.toFixed(3)} kg × ${format.money(line.unitPrice)}` : `${format.money(line.unitPrice)}`}
            </Text>
          </View>
          <View style={styles.right}>
            <Text weight="semibold">{format.money(lineTotal(line))}</Text>
            {locked ? (
              <Text tone="secondary">× {line.soldByWeight ? line.quantity.toFixed(3) : line.quantity}</Text>
            ) : (
              <View style={styles.stepper}>
                {line.soldByWeight || line.quantity <= 1 ? (
                  <IconButton icon={Trash2} tone="error" label={t('ticket.remove')} onPress={() => onRemove(line)} disabled={busy} />
                ) : (
                  <IconButton icon={Minus} label={t('ticket.decrease')} onPress={() => onQuantity(line, line.quantity - 1)} disabled={busy} />
                )}
                {line.soldByWeight ? null : (
                  <>
                    <Text weight="semibold" style={styles.qty}>
                      {line.quantity}
                    </Text>
                    <IconButton icon={Plus} tone="primary" label={t('ticket.increase')} onPress={() => onQuantity(line, line.quantity + 1)} disabled={busy} />
                  </>
                )}
              </View>
            )}
          </View>
        </View>
      ))}
    </View>
  )
}

/** Subtotal, tax, discount and total exactly as the main computed them, plus what is paid / still due. */
export function TicketTotals({ order }: { order: Order }) {
  const { t } = useTranslation('pos')
  const format = useFormatters()
  const paid = paidSoFar(order)
  return (
    <View style={styles.totals}>
      <Row label={t('ticket.subtotal')} value={format.money(order.subtotal)} />
      {order.tax > 0 ? <Row label={t('ticket.tax')} value={format.money(order.tax)} /> : null}
      {order.discount > 0 ? <Row label={t('ticket.discount')} value={`− ${format.money(order.discount)}`} /> : null}
      <View style={styles.totalRow}>
        <Text variant="heading">{t('ticket.total')}</Text>
        <Text variant="money">{format.money(order.total)}</Text>
      </View>
      {paid > 0 ? (
        <>
          <Row label={t('ticket.paid')} value={format.money(paid)} />
          <Row label={t('ticket.due')} value={format.money(remainingDue(order))} strong />
        </>
      ) : null}
    </View>
  )
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <View style={styles.row}>
      <Text tone={strong ? 'default' : 'secondary'} weight={strong ? 'semibold' : 'regular'}>
        {label}
      </Text>
      <Text tone={strong ? 'default' : 'secondary'} weight={strong ? 'semibold' : 'regular'}>
        {value}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0, gap: 2 },
  lines: { gap: theme.space.sm },
  line: {
    flexDirection: 'row',
    gap: theme.space.md,
    padding: theme.space.md,
    borderRadius: theme.radius.box,
    backgroundColor: theme.color.surface,
    borderWidth: theme.borderWidth,
    borderColor: theme.color.border
  },
  right: { alignItems: 'flex-end', gap: theme.space.sm },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm },
  qty: { minWidth: 22, textAlign: 'center' },
  totals: { gap: theme.space.xs },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: theme.space.sm,
    marginTop: theme.space.xs,
    borderTopWidth: theme.borderWidth,
    borderTopColor: theme.color.border
  }
})
