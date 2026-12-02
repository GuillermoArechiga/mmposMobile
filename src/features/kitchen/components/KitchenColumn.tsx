import type { ReactElement } from 'react'
import { ScrollView, StyleSheet, View, type RefreshControlProps } from 'react-native'
import { useTranslation } from 'react-i18next'
import { withOpacity } from '@/shared/theme/color'
import { theme } from '@/shared/theme/theme'
import { EmptyNote } from '@/shared/ui/EmptyNote'
import { ResponsiveGrid } from '@/shared/ui/ResponsiveGrid'
import { Text } from '@/shared/ui/Text'
import { toneColors } from '@/shared/ui/tone'
import { longestWait, urgencyFor, waitLabel, type KitchenColumn as ColumnId, type Urgency } from '../domain/kitchen'
import type { KitchenOrder } from '../schemas'
import { KitchenOrderCard } from './KitchenOrderCard'

const COLUMN_TONE = { PENDING: 'warning', IN_PROGRESS: 'info' } as const
const URGENCY_TONE: Record<Urgency, 'success' | 'warning' | 'error'> = { ok: 'success', late: 'warning', overdue: 'error' }

/** The orders of one status: a tinted title with the count, then the cards (as many per row as the column fits). */
export function KitchenColumn({
  id,
  orders,
  now,
  refreshControl,
  onTake,
  onRelease
}: {
  id: ColumnId
  orders: KitchenOrder[]
  now: number
  refreshControl?: ReactElement<RefreshControlProps>
  onTake?: (order: KitchenOrder) => void
  onRelease?: (order: KitchenOrder) => void
}) {
  const { t } = useTranslation('kitchen')
  const color = toneColors(COLUMN_TONE[id]).fg
  // The column's longest wait, in the urgency colour: the first thing to look at.
  const longest = longestWait(orders, now)
  const longestColor = toneColors(URGENCY_TONE[urgencyFor(longest)]).fg
  return (
    <View style={styles.column}>
      <View style={[styles.title, { backgroundColor: withOpacity(color, 0.12) }]}>
        <Text variant="label" weight="bold" style={[styles.titleText, { color }]}>
          {`${t(`columns.${id}`).toUpperCase()} · ${orders.length}`}
        </Text>
        {orders.length > 0 ? (
          <Text variant="caption" weight="bold" style={{ color: longestColor }}>
            {t('longestWait', { time: waitLabel(longest) })}
          </Text>
        ) : null}
      </View>
      <ScrollView style={styles.fill} contentContainerStyle={styles.body} showsVerticalScrollIndicator={false} refreshControl={refreshControl}>
        {orders.length === 0 ? (
          <EmptyNote>{t('emptyColumn')}</EmptyNote>
        ) : (
          <ResponsiveGrid minItem={280} max={3}>
            {orders.map((order) => (
              <KitchenOrderCard key={order.id} order={order} now={now} onTake={onTake ? () => onTake(order) : undefined} onRelease={onRelease ? () => onRelease(order) : undefined} />
            ))}
          </ResponsiveGrid>
        )}
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  column: { flex: 1, minWidth: 0 },
  fill: { flex: 1 },
  title: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.space.md,
    paddingHorizontal: theme.space.lg,
    paddingVertical: theme.space.sm,
    borderRadius: theme.radius.field
  },
  titleText: { letterSpacing: 1 },
  body: { paddingVertical: theme.space.md, paddingBottom: theme.space.x5 }
})
