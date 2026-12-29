import { useState } from 'react'
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native'
import { ChevronDown, ChevronRight, CircleX, Receipt } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { withOpacity } from '@/shared/theme/color'
import { theme } from '@/shared/theme/theme'
import { EmptyNote } from '@/shared/ui/EmptyNote'
import { IconButton } from '@/shared/ui/IconButton'
import { ResponsiveGrid } from '@/shared/ui/ResponsiveGrid'
import { SectionCard } from '@/shared/ui/SectionCard'
import { Text } from '@/shared/ui/Text'
import { OrderStatusBadge } from '@/features/order/components/OrderStatusBadge'
import { OrderAuditTrail } from '@/features/report/components/OrderAuditTrail'
import { isUnfinished, sellerOf } from '../domain/shiftTeam'
import type { ShiftOrder } from '../schemas'

/** Narrower than this the table's columns do not fit: each order is two lines instead. */
const TABLE_MIN = 680

type Props = {
  orders: ShiftOrder[]
  /** A shop's orders have no table. */
  withTables: boolean
  /** Missing when this person may not cancel. */
  onCancel?: (order: ShiftOrder) => void
}

/** The shift's orders, newest first, each with its products and its history behind a tap (the desktop's Shift page). */
export function ShiftOrders({ orders, withTables, onCancel }: Props) {
  const { t } = useTranslation('mainPos')
  const [width, setWidth] = useState(0)
  const table = width >= TABLE_MIN
  return (
    <SectionCard icon={Receipt} title={t('mainAdmin:history.orders')} action={<Text variant="caption" tone="subtle">{t('shift.ordersCount', { count: orders.length })}</Text>}>
      <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
        {orders.length === 0 ? <EmptyNote>{t('shift.noOrders')}</EmptyNote> : null}
        {table && orders.length ? <TableHead withTables={withTables} canCancel={Boolean(onCancel)} /> : null}
        {width ? orders.map((order) => <OrderLine key={order.id} order={order} table={table} withTables={withTables} onCancel={onCancel} />) : null}
      </View>
    </SectionCard>
  )
}

function TableHead({ withTables, canCancel }: { withTables: boolean; canCancel: boolean }) {
  const { t } = useTranslation('mainPos')
  return (
    <View style={[styles.row, styles.headRow]}>
      <View style={styles.chevron} />
      <Cell style={styles.numberCell} head text="#" />
      <Cell style={styles.statusCell} head text={t('shift.columns.status')} />
      {withTables ? <Cell head text={t('shift.columns.table')} /> : null}
      <Cell head text={t('shift.columns.user')} />
      <Cell head text={t('shift.columns.payment')} />
      <Cell head right text={t('shift.columns.paid')} />
      <Cell head right text={t('shift.columns.total')} />
      <Cell style={styles.timeCell} head text={t('shift.columns.time')} />
      {canCancel ? <View style={styles.cancelCell} /> : null}
    </View>
  )
}

function Cell({ text, head, right, strong, off, style }: { text: string; head?: boolean; right?: boolean; strong?: boolean; /** Canceled. */ off?: boolean; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.cell, style]}>
      <Text variant={head ? 'label' : 'caption'} weight={strong ? 'semibold' : undefined} numberOfLines={2} style={[right ? styles.right : null, off ? styles.off : null]}>
        {text}
      </Text>
    </View>
  )
}

function OrderLine({ order, table, withTables, onCancel }: { order: ShiftOrder; table: boolean; withTables: boolean; onCancel?: (order: ShiftOrder) => void }) {
  const { t } = useTranslation('mainPos')
  const { money, time } = useFormatters()
  const [expanded, setExpanded] = useState(false)
  const canceled = order.status === 'CANCELED'
  const Chevron = expanded ? ChevronDown : ChevronRight
  const seller = sellerOf(order) || t('mainAdmin:history.unknownUser')
  const payment = order.paymentMethods?.map((code) => t(`pos:pay.methods.${code}`, { defaultValue: code })).join(', ') || '-'
  const at = time(order.paidAt ?? order.completedAt ?? order.canceledAt ?? order.updatedAt)
  const cancel = onCancel && isUnfinished(order) ? <IconButton icon={CircleX} tone="error" label={t('pos:cancel.title')} onPress={() => onCancel(order)} /> : null
  const number = `#${order.displayNumber ?? ''}`
  return (
    <View style={[styles.order, canceled ? styles.canceled : null]}>
      <View style={styles.row}>
        <Pressable
          onPress={() => setExpanded(!expanded)}
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          accessibilityHint={t(expanded ? 'shift.hideOrderItems' : 'shift.showOrderItems')}
          style={({ pressed }) => [styles.row, styles.fill, pressed ? styles.pressed : null]}
        >
          <View style={styles.chevron}>
            <Chevron size={16} color={theme.color.textFaint} />
          </View>
          {table ? (
            <>
              <Cell style={styles.numberCell} strong off={canceled} text={String(order.displayNumber ?? '')} />
              <View style={styles.statusCell}>
                <OrderStatusBadge status={order.status} />
              </View>
              {withTables ? <Cell text={order.tableName ?? '-'} /> : null}
              <Cell text={seller} />
              <Cell text={payment} />
              <Cell right text={money(order.paidAmount)} />
              <Cell right strong off={canceled} text={money(order.total)} />
              <Cell style={styles.timeCell} text={at} />
            </>
          ) : (
            <>
              <View style={[styles.fill, styles.words]}>
                <View style={styles.title}>
                  <Text weight="semibold" style={canceled ? styles.off : null}>
                    {[number, withTables ? order.tableName : null].filter(Boolean).join(' · ')}
                  </Text>
                  <OrderStatusBadge status={order.status} />
                </View>
                <Text variant="label">{[seller, payment, at].join(' · ')}</Text>
              </View>
              <View style={styles.amounts}>
                <Text weight="semibold" style={[styles.number, canceled ? styles.off : null]}>
                  {money(order.total)}
                </Text>
                <Text variant="label" style={styles.number}>{`${t('shift.columns.paid')} ${money(order.paidAmount)}`}</Text>
              </View>
            </>
          )}
        </Pressable>
        {onCancel && (table || cancel) ? <View style={styles.cancelCell}>{cancel}</View> : null}
      </View>
      {expanded ? <OrderDetail order={order} /> : null}
    </View>
  )
}

function OrderDetail({ order }: { order: ShiftOrder }) {
  const { t } = useTranslation('mainPos')
  const { money, number } = useFormatters()
  return (
    <View style={styles.detail}>
      {order.status === 'CANCELED' && order.cancelReason ? (
        <View style={styles.reason}>
          <CircleX size={15} color={theme.color.error} />
          <Text variant="caption" tone="error" style={styles.fill}>
            {`${t('shift.cancelReason')}: ${order.cancelReason}`}
          </Text>
        </View>
      ) : null}
      <ResponsiveGrid minItem={300} max={2} gap={theme.space.lg}>
        {order.items.length === 0 ? (
          <Text variant="caption" tone="muted">
            {t('shift.noItems')}
          </Text>
        ) : (
          <View>
            <View style={[styles.item, styles.headRow]}>
              <Cell style={styles.nameCell} head text={t('shift.columns.item')} />
              <Cell style={styles.quantityCell} head right text={t('shift.columns.quantity')} />
              <Cell head right text={t('shift.columns.unit')} />
              <Cell head right text={t('shift.columns.total')} />
            </View>
            {order.items.map((item) => (
              <View key={item.id} style={styles.item}>
                <View style={styles.nameCell}>
                  <Text variant="caption" weight="medium">
                    {`${item.itemName ?? t('shift.columns.item')}${item.variationName ? ` (${item.variationName})` : ''}`}
                  </Text>
                  {item.modifiers ? <Text variant="label">{item.modifiers}</Text> : null}
                </View>
                <Cell style={styles.quantityCell} right text={number(item.quantity)} />
                <Cell right text={money(item.unitPrice)} />
                <Cell right strong text={money(item.total)} />
              </View>
            ))}
          </View>
        )}
        <OrderAuditTrail auditLogs={order.auditLogs} />
      </ResponsiveGrid>
    </View>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1, minWidth: 0 },
  words: { gap: theme.space.xs },
  row: { minHeight: theme.touch.button, flexDirection: 'row', alignItems: 'center', gap: theme.space.md },
  headRow: { minHeight: 32, borderBottomWidth: theme.borderWidth, borderBottomColor: theme.color.border },
  pressed: { opacity: 0.7 },
  order: { paddingVertical: theme.space.xs, borderBottomWidth: theme.borderWidth, borderBottomColor: theme.color.border },
  canceled: { opacity: 0.6 },
  off: { textDecorationLine: 'line-through', color: theme.color.textFaint },
  chevron: { width: 18, alignItems: 'center' },
  cell: { flex: 1, minWidth: 0 },
  numberCell: { flex: 0, width: 34 },
  statusCell: { width: 104, flex: 0 },
  timeCell: { flex: 0, width: 76 },
  cancelCell: { width: 40, alignItems: 'center' },
  right: { textAlign: 'right', fontVariant: ['tabular-nums'] },
  title: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: theme.space.sm },
  amounts: { alignItems: 'flex-end' },
  number: { fontVariant: ['tabular-nums'] },
  detail: { gap: theme.space.lg, marginVertical: theme.space.sm, padding: theme.space.lg, borderRadius: theme.radius.card, backgroundColor: theme.color.page },
  reason: { flexDirection: 'row', gap: theme.space.sm, padding: theme.space.md, borderRadius: theme.radius.field, backgroundColor: withOpacity(theme.color.error, 0.08) },
  item: { flexDirection: 'row', gap: theme.space.md, paddingVertical: theme.space.sm },
  nameCell: { flex: 2, minWidth: 0 },
  quantityCell: { flex: 0, width: 44 }
})
