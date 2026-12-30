import { StyleSheet, View } from 'react-native'
import { HandPlatter, Minus, Plus, ReceiptText, Trash2 } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { queryKey } from '@/shared/query/queryState'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { theme } from '@/shared/theme/theme'
import { Button } from '@/shared/ui/Button'
import { EmptyNote } from '@/shared/ui/EmptyNote'
import { IconButton } from '@/shared/ui/IconButton'
import { Text } from '@/shared/ui/Text'
import { kitchenSent, lineTotal, paidSoFar, remainingDue } from '../domain/orderRules'
import type { Order, OrderItem, StockLeft } from '../schemas'
import { posService } from '../services/posService'
import { KitchenBadges } from './TableCards'
import { usePosSession } from '../store/usePosSession'

/** The order's lines: name, variation and modifiers, quantity steppers (weighed lines only remove), line total. */
export function TicketLines({
  order,
  locked,
  busy,
  withStock = false,
  onQuantity,
  onRemove,
  onDeliver
}: {
  order: Order
  locked: boolean
  busy: boolean
  /** What is left of each product (the store's checkout). */
  withStock?: boolean
  onQuantity: (line: OrderItem, quantity: number) => void
  onRemove: (line: OrderItem) => void
  /** What the kitchen has ready of a line went to the table (restaurants). */
  onDeliver?: (line: OrderItem) => void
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
                {line.modifiers.map((m) => `+ ${m.name ?? ''}${m.price ? ` ${format.money(m.price)}` : ''}`).join('   ')}
              </Text>
            ) : null}
            <View style={styles.amount}>
              <Text variant="caption" tone="secondary" style={styles.price}>
                {line.soldByWeight ? `${format.money(line.unitPrice)} × ${line.quantity.toFixed(3)} kg` : `${format.money(line.unitPrice)} × ${line.quantity}`}
              </Text>
              {withStock ? null : <SentMark line={line} />}
            </View>
            <KitchenLine order={order} line={line} busy={busy} onDeliver={onDeliver} />
            {line.notes ? (
              <Text variant="caption" tone="secondary">
                {line.notes}
              </Text>
            ) : null}
            {withStock && line.itemId ? <StockNote itemId={line.itemId} variationId={line.variationId} tracked={line.trackInventory} quantity={line.quantity} /> : null}
          </View>
          <View style={styles.right}>
            <Text weight="semibold">{format.money(lineTotal(line))}</Text>
            {locked ? null : (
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

/** How far the kitchen is with a line, and taking what is ready to the table. Nothing where no kitchen screen is used. */
function KitchenLine({ order, line, busy, onDeliver }: { order: Order; line: OrderItem; busy: boolean; onDeliver?: (line: OrderItem) => void }) {
  const { t } = useTranslation('pos')
  const progress = order.kitchen?.lines.find((l) => l.orderItemId === line.id)
  if (!progress || !onDeliver) return null
  return (
    <View style={styles.kitchen}>
      <KitchenBadges progress={progress} />
      {progress.ready > 0 ? <Button size="sm" block={false} icon={HandPlatter} label={t('tables.kitchen.deliver')} disabled={busy} onPress={() => onDeliver(line)} /> : null}
    </View>
  )
}

/** A little ticket on what already came out of the kitchen or bar printer; with how many, when some are left to send. */
function SentMark({ line }: { line: OrderItem }) {
  const { t } = useTranslation('pos')
  const state = kitchenSent(line)
  if (!state) return null
  const color = state.complete ? theme.color.success : theme.color.warning
  return (
    <View style={styles.sent}>
      <ReceiptText size={14} color={color} />
      <Text variant="caption" weight="semibold" style={{ color }}>
        {state.complete ? t('ticket.sent') : t('ticket.partlySent', { sent: state.sent, total: state.total })}
      </Text>
    </View>
  )
}

/** What is left after this line: selling takes from the stock as it is added, not when it is charged. */
function StockNote({ itemId, variationId, tracked, quantity }: { itemId: string; variationId: string | null; tracked: boolean; quantity: number }) {
  const { t } = useTranslation('pos')
  const format = useFormatters()
  const locationId = usePosSession((s) => s.locationId) ?? ''
  const { data, status } = useLiveQuery<StockLeft | null>({
    cacheKey: queryKey('lan', 'stockLeft', { itemId, variationId: variationId ?? '', quantity }),
    fetcher: async () => (await posService.stockLeft(itemId, variationId, locationId)) ?? null,
    enabled: Boolean(locationId)
  })
  if (status !== 'ready') return null
  // Followed but never received: there is nothing of it.
  const left = data ? data.quantity : tracked ? 0 : null
  if (left === null) return null
  const color = left <= 0 ? theme.color.error : data?.minStock != null && left <= data.minStock ? theme.color.warning : theme.color.success
  return (
    <Text variant="caption" weight="semibold" style={{ color }}>
      {left <= 0 ? t('ticket.stockOut') : t('ticket.stockLeft', { quantity: format.number(left, 3) })}
    </Text>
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
  kitchen: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: theme.space.sm, paddingVertical: theme.space.xs },
  amount: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: theme.space.sm },
  /** Wide enough for a weight, so the marks line up in every line. */
  price: { minWidth: 132 },
  sent: { flexDirection: 'row', alignItems: 'center', gap: theme.space.xs },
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
