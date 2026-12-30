import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { useRouter } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { ChevronDown } from 'lucide-react-native'
import { extrasText } from '@/shared/format/extras'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { usePaymentMethodLabel } from '@/shared/hooks/usePaymentMethodLabel'
import { theme } from '@/shared/theme/theme'
import { EmptyNote } from '@/shared/ui/EmptyNote'
import { SectionCard } from '@/shared/ui/SectionCard'
import { Text } from '@/shared/ui/Text'
import { TextLink } from '@/shared/ui/TextLink'
import { OrderStatusBadge } from '@/features/order/components/OrderStatusBadge'
import type { FeedOrder } from '@/features/report/schemas'

/** What was sold on one order; removed lines stay visible, struck through. */
function OrderLines({ items, discount }: Pick<FeedOrder, 'items' | 'discount'>) {
  const { t } = useTranslation('reportToday')
  const format = useFormatters()
  if (items.length === 0) {
    return (
      <Text variant="caption" tone="muted">
        {t('orders.noItems')}
      </Text>
    )
  }
  return (
    <View style={styles.lines}>
      {items.map((item) => {
        const removed = Boolean(item.deletedAt)
        return (
          <View key={item.id} style={[styles.lineRow, removed ? { opacity: 0.5 } : null]}>
            <Text variant="caption" tone="muted" style={styles.qty}>
              {format.number(item.quantity)}×
            </Text>
            <Text variant="caption" numberOfLines={2} style={[styles.flex, removed ? styles.struck : null]}>
              {item.name}
              {item.variationName ? ` · ${item.variationName}` : ''}
              {item.modifiers.length > 0 ? ` · ${extrasText(item.modifiers, format.money)}` : ''}
            </Text>
            <Text variant="caption" weight="semibold">
              {format.money(item.total)}
            </Text>
          </View>
        )
      })}
      {discount > 0 ? (
        <View style={styles.lineRow}>
          <Text variant="caption" style={[styles.flex, styles.discount]}>
            {t('orders:itemsTable.discount')}
          </Text>
          <Text variant="caption" weight="semibold">
            −{format.money(discount)}
          </Text>
        </View>
      ) : null}
    </View>
  )
}

/** Live feed of the latest orders of the day. Tap an order to see its items. */
export function TodayOrders({ orders, total }: { orders: FeedOrder[]; total: number }) {
  const { t } = useTranslation('reportToday')
  const format = useFormatters()
  const label = usePaymentMethodLabel()
  const router = useRouter()
  const [openId, setOpenId] = useState<string | null>(null)

  return (
    <SectionCard
      title={t('orders.title')}
      subtitle={t('orders.subtitle', { shown: orders.length, total })}
      action={<TextLink label={t('orders.viewAll')} onPress={() => router.navigate('/manager/orders' as never)} />}
    >
      {orders.length === 0 ? (
        <EmptyNote>{t('orders.empty')}</EmptyNote>
      ) : (
        <View style={styles.list}>
          {orders.map((o) => {
            const open = openId === o.id
            return (
              <View key={o.id} style={styles.item}>
                <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpenId(open ? null : o.id)} style={styles.head}>
                  <Text variant="caption" tone="muted" style={styles.time}>
                    {format.time(o.createdAt)}
                  </Text>
                  <View style={styles.flex}>
                    <Text weight="medium" numberOfLines={1}>
                      {o.tableName || '—'}
                    </Text>
                    <Text variant="label" numberOfLines={1}>
                      {o.userName}
                      {o.paymentMethods.length ? ` · ${o.paymentMethods.map(label).join(', ')}` : ''}
                    </Text>
                  </View>
                  <View style={styles.right}>
                    <Text variant="money" style={[styles.amount, o.status === 'CANCELED' ? styles.struck : null]}>
                      {format.money(o.total)}
                    </Text>
                    <OrderStatusBadge status={o.status} />
                  </View>
                  <ChevronDown size={14} color={theme.color.textMuted} style={open ? styles.flip : undefined} />
                </Pressable>
                {open ? <OrderLines items={o.items} discount={o.discount} /> : null}
              </View>
            )
          })}
        </View>
      )}
    </SectionCard>
  )
}

const styles = StyleSheet.create({
  list: { gap: theme.space.md },
  item: { gap: theme.space.sm, paddingBottom: theme.space.md, borderBottomWidth: theme.borderWidth, borderBottomColor: theme.color.border },
  head: { minHeight: theme.touch.minTarget, flexDirection: 'row', alignItems: 'center', gap: theme.space.md },
  time: { width: 44 },
  flex: { flex: 1 },
  right: { alignItems: 'flex-end', gap: theme.space.xs },
  amount: { fontSize: theme.fontSize.base },
  struck: { textDecorationLine: 'line-through', opacity: 0.6 },
  flip: { transform: [{ rotate: '180deg' }] },
  lines: { gap: theme.space.sm, paddingLeft: 52 },
  lineRow: { flexDirection: 'row', alignItems: 'baseline', gap: theme.space.sm },
  qty: { width: 34 },
  discount: { paddingLeft: 34 + theme.space.sm }
})
