import type { ReactElement } from 'react'
import { ScrollView, StyleSheet, View, type RefreshControlProps } from 'react-native'
import { useTranslation } from 'react-i18next'
import { withOpacity } from '@/shared/theme/color'
import { theme } from '@/shared/theme/theme'
import { EmptyNote } from '@/shared/ui/EmptyNote'
import { ResponsiveGrid } from '@/shared/ui/ResponsiveGrid'
import { Text } from '@/shared/ui/Text'
import { toneColors } from '@/shared/ui/tone'
import type { KitchenColumn as ColumnId } from '../domain/kitchen'
import type { KitchenOrder } from '../schemas'
import { KitchenOrderCard } from './KitchenOrderCard'

const COLUMN_TONE = { PENDING: 'warning', IN_PROGRESS: 'info' } as const

/** The orders of one status: a tinted title with the count, then the cards (as many per row as the column fits). */
export function KitchenColumn({ id, orders, now, refreshControl }: { id: ColumnId; orders: KitchenOrder[]; now: number; refreshControl?: ReactElement<RefreshControlProps> }) {
  const { t } = useTranslation('kitchen')
  const color = toneColors(COLUMN_TONE[id]).fg
  return (
    <View style={styles.column}>
      <View style={[styles.title, { backgroundColor: withOpacity(color, 0.12) }]}>
        <Text variant="label" weight="bold" style={[styles.titleText, { color }]}>
          {`${t(`columns.${id}`).toUpperCase()} · ${orders.length}`}
        </Text>
      </View>
      <ScrollView style={styles.fill} contentContainerStyle={styles.body} showsVerticalScrollIndicator={false} refreshControl={refreshControl}>
        {orders.length === 0 ? (
          <EmptyNote>{t('emptyColumn')}</EmptyNote>
        ) : (
          <ResponsiveGrid minItem={280} max={3}>
            {orders.map((order) => (
              <KitchenOrderCard key={order.id} order={order} now={now} />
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
  title: { paddingHorizontal: theme.space.lg, paddingVertical: theme.space.sm, borderRadius: theme.radius.field },
  titleText: { letterSpacing: 1 },
  body: { paddingVertical: theme.space.md, paddingBottom: theme.space.x5 }
})
