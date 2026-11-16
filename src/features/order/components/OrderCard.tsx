import { Pressable, StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { ChevronDown, Package, Table2 } from 'lucide-react-native'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { theme } from '@/shared/theme/theme'
import { Button } from '@/shared/ui/Button'
import { Text } from '@/shared/ui/Text'
import { shortId } from '../domain/orderFilters'
import type { Order } from '../schemas'
import { OrderStatusBadge } from './OrderStatusBadge'

type Props = {
  order: Order
  expanded: boolean
  onToggle: () => void
  showTable: boolean
  canCancel: boolean
  onCancel: () => void
  /** Facturama: paid orders get an Invoice button, disabled when the location has no active account. */
  invoice?: { configured: boolean; onPress: () => void }
}

/** One order: id, status, total, table/items/payment/date, its lines when expanded, and the cancel action. */
export function OrderCard({ order, expanded, onToggle, showTable, canCancel, onCancel, invoice }: Props) {
  const { t } = useTranslation('orders')
  const { t: tInvoice } = useTranslation('facturama')
  const format = useFormatters()
  const activeCount = order.items.filter((i) => i.isActive).length
  const payments = order.payments.length ? order.payments.map((p) => t(`method.${p.method}`, { defaultValue: p.method })).join(' + ') : null

  return (
    <View style={styles.card}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded }} onPress={onToggle} style={styles.head}>
        <ChevronDown size={16} color={theme.color.textMuted} style={expanded ? undefined : styles.collapsed} />
        <View style={styles.main}>
          <View style={styles.line}>
            <Text variant="caption" tone="muted">
              {shortId(order.id)}
            </Text>
            <OrderStatusBadge status={order.status} />
            <Text variant="money" style={styles.total}>
              {format.money(order.total)}
            </Text>
          </View>
          <View style={styles.meta}>
            {showTable ? (
              <View style={styles.metaItem}>
                <Table2 size={11} color={theme.color.textMuted} />
                <Text variant="caption" tone="muted">
                  {order.restaurantTable?.name ?? t('noTable')}
                </Text>
              </View>
            ) : null}
            <View style={styles.metaItem}>
              <Package size={11} color={theme.color.textMuted} />
              <Text variant="caption" tone="muted">
                {activeCount}
              </Text>
            </View>
            {payments ? (
              <Text variant="caption" tone="muted">
                {payments}
              </Text>
            ) : null}
            <Text variant="caption" tone="muted">
              {format.dateTime(order.createdAt)}
            </Text>
          </View>
          {order.status === 'CANCELED' && order.cancelReason ? (
            <Text variant="caption" tone="subtle">
              {order.cancelReason}
            </Text>
          ) : null}
        </View>
      </Pressable>

      {canCancel || invoice ? (
        <View style={styles.actions}>
          {invoice ? <Button variant="outline" label={tInvoice('invoice.button')} onPress={invoice.onPress} disabled={!invoice.configured} /> : null}
          {canCancel ? <Button variant="danger" label={t('cancel')} onPress={onCancel} /> : null}
          {invoice && !invoice.configured ? (
            <Text variant="caption" tone="muted">
              {tInvoice('invoice.notConfigured')}
            </Text>
          ) : null}
        </View>
      ) : null}

      {expanded ? (
        <View style={styles.lines}>
          {order.items.length === 0 ? (
            <Text variant="caption" tone="muted">
              {t('itemsTable.empty')}
            </Text>
          ) : (
            order.items.map((item) => (
              <View key={item.id} style={[styles.lineRow, item.isActive ? null : styles.removed]}>
                <View style={styles.main}>
                  <Text weight="medium" style={item.isActive ? undefined : styles.struck}>
                    {item.name ?? t('itemsTable.unknown')}
                  </Text>
                  {item.variationName ? (
                    <Text variant="caption" tone="muted">
                      {item.variationName}
                    </Text>
                  ) : null}
                  {item.notes ? (
                    <Text variant="caption" tone="subtle">
                      {item.notes}
                    </Text>
                  ) : null}
                  <Text variant="caption" tone="muted">
                    {format.number(item.quantity)}
                    {item.soldByWeight ? ' kg' : ''} × {format.money(item.unitPrice)}
                  </Text>
                </View>
                <Text variant="money" style={styles.itemTotal}>
                  {format.money(item.total)}
                </Text>
              </View>
            ))
          )}
        </View>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  card: { borderTopWidth: theme.borderWidth, borderTopColor: theme.color.border },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: theme.space.sm, padding: theme.space.md },
  collapsed: { transform: [{ rotate: '-90deg' }] },
  main: { flex: 1, gap: theme.space.xs },
  line: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm },
  total: { marginLeft: 'auto', fontSize: theme.fontSize.base },
  meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: theme.space.md, rowGap: theme.space.xs },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: theme.space.xs },
  actions: { gap: theme.space.sm, paddingHorizontal: theme.space.md, paddingBottom: theme.space.md, paddingLeft: 36 },
  lines: { gap: theme.space.md, padding: theme.space.md, backgroundColor: theme.color.page },
  lineRow: { flexDirection: 'row', alignItems: 'flex-start', gap: theme.space.md },
  removed: { opacity: 0.5 },
  struck: { textDecorationLine: 'line-through' },
  itemTotal: { fontSize: theme.fontSize.base }
})
