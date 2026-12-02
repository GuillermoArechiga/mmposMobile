import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { Clock, Monitor, ShoppingBag, TrendingUp } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { theme } from '@/shared/theme/theme'
import { Badge } from '@/shared/ui/Badge'
import { KpiTile } from '@/shared/ui/KpiTile'
import { ResponsiveGrid } from '@/shared/ui/ResponsiveGrid'
import { Text } from '@/shared/ui/Text'
import { toneColors, type Tone } from '@/shared/ui/tone'
import { minutesOpen, urgencyFor, waitLabel } from '@/features/kitchen/domain/kitchen'
import type { PosState } from '@/features/pos/schemas'
import { oldestFirst, runningTotal, statusCounts } from '../domain/summary'

const STATUS_TONE: Record<string, Tone> = { PENDING: 'warning', IN_PROGRESS: 'error', SERVED: 'info', BILLING: 'success' }
const URGENCY_TONE = { ok: 'neutral', late: 'warning', overdue: 'error' } as const

/**
 * The POS summary (the desktop's SecondaryPosDisplay): the open shift, how many orders are active and what they add up
 * to, a pill per status, and every active order with how long it has been open and its total. Read-only.
 */
export function SummaryScreen({ state, now, refreshing, onRefresh }: { state: PosState; now: number; refreshing: boolean; onRefresh: () => void }) {
  const { t } = useTranslation('display')
  const format = useFormatters()
  const orders = oldestFirst(state.orders)
  const counts = statusCounts(orders)
  const shiftTime = state.shift?.openedAt ? format.time(state.shift.openedAt) : null

  return (
    <ScrollView
      style={styles.flex}
      contentContainerStyle={styles.body}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.color.primary} />}
    >
      <ResponsiveGrid minItem={180} max={3}>
        <KpiTile icon={Clock} iconColor={theme.color.primary} label={state.shift ? t('summary.shiftSince', { time: shiftTime ?? '—' }) : t('summary.noShift')} value={shiftTime ?? '—'} />
        <KpiTile icon={ShoppingBag} iconColor={theme.color.secondary} label={t('summary.active')} value={String(orders.length)} />
        <KpiTile icon={TrendingUp} iconColor={theme.color.success} label={t('summary.runningTotal')} value={format.money(runningTotal(orders))} />
      </ResponsiveGrid>

      {counts.length > 0 ? (
        <View style={styles.pills}>
          {counts.map(({ status, count }) => (
            <Badge key={status} label={`${t(`summary.status.${status}`)} · ${count}`} tone={STATUS_TONE[status] ?? 'neutral'} />
          ))}
        </View>
      ) : null}

      {orders.length === 0 ? (
        <View style={styles.empty}>
          <Monitor size={56} strokeWidth={1.25} color={theme.color.textFaint} />
          <Text tone="muted">{t('summary.empty')}</Text>
        </View>
      ) : (
        <View style={styles.list}>
          {orders.map((order) => {
            const minutes = minutesOpen(order.createdAt, now)
            const urgency = urgencyFor(minutes)
            const tone = STATUS_TONE[order.status] ?? 'neutral'
            return (
              <View key={order.id} style={styles.row}>
                <View style={[styles.dot, { backgroundColor: toneColors(tone).fg }]} />
                <View style={styles.flex}>
                  <View style={styles.titleRow}>
                    <Text weight="semibold" style={styles.name} numberOfLines={1}>
                      {order.tableName ?? t('summary.order')}
                    </Text>
                    <Badge label={t(`summary.status.${order.status}`, { defaultValue: order.status })} tone={tone} />
                  </View>
                  <Text variant="caption" tone="muted">
                    {t('summary.items', { count: order.itemCount })} · #{order.id.slice(0, 8).toUpperCase()}
                  </Text>
                </View>
                <View style={styles.time}>
                  <Clock size={13} color={toneColors(URGENCY_TONE[urgency]).fg} />
                  <Text variant="caption" weight={urgency === 'ok' ? 'regular' : 'bold'} style={{ color: toneColors(URGENCY_TONE[urgency]).fg }}>
                    {order.createdAt ? waitLabel(minutes) : '—'}
                  </Text>
                </View>
                <Text weight="bold" style={styles.total}>
                  {format.money(order.total)}
                </Text>
              </View>
            )
          })}
        </View>
      )}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  body: { gap: theme.space.lg, padding: theme.gutter, paddingBottom: theme.space.x5 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.space.sm },
  empty: { alignItems: 'center', gap: theme.space.md, paddingVertical: theme.space.x5 },
  list: { gap: theme.space.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space.md,
    padding: theme.space.md,
    borderRadius: theme.radius.box,
    borderWidth: theme.borderWidth,
    borderColor: theme.color.border,
    backgroundColor: theme.color.surface
  },
  dot: { width: 12, height: 12, borderRadius: 6 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm },
  name: { fontSize: 17, lineHeight: 22, flexShrink: 1 },
  time: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  total: { minWidth: 72, textAlign: 'right', fontVariant: ['tabular-nums'] }
})
