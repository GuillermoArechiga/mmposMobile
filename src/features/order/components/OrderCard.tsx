import { Pressable, StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { Ban, ChevronDown, FileText, Package, Table2, Wallet } from 'lucide-react-native'
import { extrasText } from '@/shared/format/extras'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { theme } from '@/shared/theme/theme'
import { Button } from '@/shared/ui/Button'
import { Text } from '@/shared/ui/Text'
import { shortId } from '../domain/orderFilters'
import type { Order } from '../schemas'
import { OrderStatusBadge } from './OrderStatusBadge'
import { Badge } from '@/shared/ui/Badge'

type Props = {
  order: Order
  expanded: boolean
  onToggle: () => void
  showTable: boolean
  canCancel: boolean
  onCancel: () => void
  /** Facturama: paid orders get an Invoice button, disabled when the location has no active account. */
  invoice?: { configured: boolean; invoiced: boolean; onPress: () => void }
}

/**
 * One order as a two-line row (id · time and total; status and table / items / payment), tap to open its lines and
 * its actions. Actions live in the open row only, so the list stays a scannable list.
 */
export function OrderCard({ order, expanded, onToggle, showTable, canCancel, onCancel, invoice }: Props) {
  const { t } = useTranslation('orders')
  const { t: tInvoice } = useTranslation('facturama')
  const format = useFormatters()
  const activeCount = order.items.filter((i) => i.isActive).length
  const payments = order.payments.length ? order.payments.map((p) => t(`method.${p.method}`, { defaultValue: p.method })).join(' + ') : null
  const canceled = order.status === 'CANCELED'

  return (
    <View style={styles.card}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded }} onPress={onToggle} style={({ pressed }) => [styles.head, pressed ? styles.pressed : null]}>
        <View style={styles.main}>
          <View style={styles.line}>
            <Text weight="semibold" numberOfLines={1} style={styles.flex}>
              {shortId(order.id).toUpperCase()}
              <Text variant="caption" tone="muted">{`  ·  ${format.time(order.createdAt)}`}</Text>
            </Text>
            <Text variant="money" style={[styles.total, canceled ? styles.struck : null]}>
              {format.money(order.total)}
            </Text>
          </View>
          <View style={styles.line}>
            <OrderStatusBadge status={order.status} />
            {invoice?.invoiced ? <Badge label={tInvoice('invoice.invoiced')} tone="info" /> : null}
            <View style={styles.meta}>
              {showTable ? <Meta icon={Table2} text={order.restaurantTable?.name ?? t('noTable')} /> : null}
              <Meta icon={Package} text={String(activeCount)} />
              {payments ? <Meta icon={Wallet} text={payments} /> : null}
            </View>
            <ChevronDown size={16} color={theme.color.textMuted} style={expanded ? styles.open : undefined} />
          </View>
          {canceled && order.cancelReason ? (
            <Text variant="caption" tone="subtle" numberOfLines={2}>
              {order.cancelReason}
            </Text>
          ) : null}
        </View>
      </Pressable>

      {expanded ? (
        <View style={styles.body}>
          <Text variant="caption" tone="muted">
            {format.dateTime(order.createdAt)}
          </Text>
          {order.items.length === 0 ? (
            <Text variant="caption" tone="muted">
              {t('itemsTable.empty')}
            </Text>
          ) : (
            <View style={styles.lines}>
              {order.items.map((item) => (
                <View key={item.id} style={[styles.lineRow, item.isActive ? null : styles.removed]}>
                  <View style={styles.qty}>
                    <Text variant="caption" weight="semibold" tone="secondary">
                      {format.number(item.quantity)}
                      {item.soldByWeight ? ' kg' : '×'}
                    </Text>
                  </View>
                  <View style={styles.flex}>
                    <Text weight="medium" numberOfLines={2} style={item.isActive ? undefined : styles.struck}>
                      {item.name ?? t('itemsTable.unknown')}
                    </Text>
                    {item.variationName || item.modifiers.length > 0 || item.notes ? (
                      <Text variant="caption" tone="muted" >
                        {[item.variationName, extrasText(item.modifiers, format.money), item.notes].filter(Boolean).join(' · ')}
                      </Text>
                    ) : null}
                    <Text variant="label">{format.money(item.unitPrice)}</Text>
                  </View>
                  <Text weight="semibold" style={styles.itemTotal}>
                    {format.money(item.total)}
                  </Text>
                </View>
              ))}
              {order.discount > 0 ? (
                <View style={styles.lineRow}>
                  <Text style={styles.flex}>{t('itemsTable.discount')}</Text>
                  <Text weight="semibold" style={styles.itemTotal}>
                    −{format.money(order.discount)}
                  </Text>
                </View>
              ) : null}
            </View>
          )}

          {canCancel || invoice ? (
            <View style={styles.actions}>
              {invoice ? (
                <View style={styles.flex}>
                  <Button variant="outline" size="sm" icon={FileText} label={tInvoice(invoice.invoiced ? 'invoice.view' : 'invoice.button')} onPress={invoice.onPress} disabled={!invoice.configured} />
                </View>
              ) : null}
              {canCancel ? (
                <View style={styles.flex}>
                  <Button variant="dangerSoft" size="sm" icon={Ban} label={t('cancel')} onPress={onCancel} />
                </View>
              ) : null}
            </View>
          ) : null}
          {invoice && !invoice.configured ? (
            <Text variant="label" style={styles.note}>
              {tInvoice('invoice.notConfigured')}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  )
}

function Meta({ icon: Icon, text }: { icon: typeof Package; text: string }) {
  return (
    <View style={styles.metaItem}>
      <Icon size={12} color={theme.color.textMuted} />
      <Text variant="caption" tone="muted" numberOfLines={1}>
        {text}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  card: { borderTopWidth: theme.borderWidth, borderTopColor: theme.color.border },
  head: { paddingHorizontal: theme.space.lg, paddingVertical: theme.space.md },
  pressed: { backgroundColor: theme.color.page },
  main: { gap: theme.space.sm },
  flex: { flex: 1 },
  line: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm },
  total: { fontSize: theme.fontSize.base },
  meta: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: theme.space.md, overflow: 'hidden' },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1 },
  open: { transform: [{ rotate: '180deg' }] },
  body: { gap: theme.space.md, paddingHorizontal: theme.space.lg, paddingTop: theme.space.md, paddingBottom: theme.space.lg, backgroundColor: theme.color.page, borderTopWidth: theme.borderWidth, borderTopColor: theme.color.border },
  lines: { gap: theme.space.md },
  lineRow: { flexDirection: 'row', alignItems: 'flex-start', gap: theme.space.md },
  qty: { minWidth: 34, paddingVertical: 2, paddingHorizontal: 6, borderRadius: theme.radius.selector, alignItems: 'center', backgroundColor: theme.color.surface },
  removed: { opacity: 0.5 },
  struck: { textDecorationLine: 'line-through' },
  itemTotal: { fontVariant: ['tabular-nums'] },
  actions: { flexDirection: 'row', gap: theme.space.sm, paddingTop: theme.space.xs },
  note: { textAlign: 'center' }
})
