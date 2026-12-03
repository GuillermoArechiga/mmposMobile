import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { Banknote, Clock, Monitor, ShoppingBag, TrendingUp } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { usePaymentMethodLabel } from '@/shared/hooks/usePaymentMethodLabel'
import { usePullRefresh } from '@/shared/hooks/usePullRefresh'
import { theme } from '@/shared/theme/theme'
import { Badge } from '@/shared/ui/Badge'
import { KpiTile } from '@/shared/ui/KpiTile'
import { ResponsiveGrid } from '@/shared/ui/ResponsiveGrid'
import { Text } from '@/shared/ui/Text'
import { toneColors, type Tone } from '@/shared/ui/tone'
import { minutesOpen, urgencyFor, waitLabel } from '@/features/kitchen/domain/kitchen'
import type { PosState } from '@/features/pos/schemas'
import { methodCodes, oldestFirst, runningTotal, showsSales, statusCounts } from '../domain/summary'

const STATUS_TONE: Record<string, Tone> = { PENDING: 'warning', IN_PROGRESS: 'error', SERVED: 'info', BILLING: 'success' }
const URGENCY_TONE = { ok: 'neutral', late: 'warning', overdue: 'error' } as const

/**
 * The POS summary (the desktop's SecondaryPosDisplay): the open shift and what it has sold, the active orders with a
 * pill per status and how long each has been open, and on a retail POS the latest sales. Read-only. It refreshes
 * silently; the spinner shows only when someone pulls.
 */
export function SummaryScreen({ state, now, onRefresh }: { state: PosState; now: number; onRefresh: () => Promise<unknown> }) {
  const { t } = useTranslation('display')
  const format = useFormatters()
  const pull = usePullRefresh(onRefresh)
  const orders = oldestFirst(state.orders)
  const counts = statusCounts(orders)
  const openedAt = state.shift?.openedAt ?? null
  const retail = showsSales(state)
  const sales = state.sales

  return (
    <ScrollView
      style={styles.flex}
      contentContainerStyle={styles.body}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={pull.refreshing} onRefresh={pull.onRefresh} tintColor={theme.color.primary} />}
    >
      <ResponsiveGrid minItem={150} max={4}>
        {/* The date too: a shift left open since yesterday must not read as opened this morning. */}
        <KpiTile icon={Clock} iconColor={theme.color.primary} label={state.shift ? t('summary.shiftOpen') : t('summary.noShift')} value={openedAt ? format.time(openedAt) : '—'} hint={openedAt ? format.date(openedAt) : null} />
        {sales ? <KpiTile icon={Banknote} iconColor={theme.color.success} label={t('summary.shiftSales')} value={format.money(sales.total)} hint={t('summary.salesCount', { count: sales.count })} /> : null}
        {!retail || orders.length > 0 ? <KpiTile icon={ShoppingBag} iconColor={theme.color.secondary} label={t('summary.active')} value={String(orders.length)} /> : null}
        {!retail || orders.length > 0 ? <KpiTile icon={TrendingUp} iconColor={theme.color.success} label={t('summary.runningTotal')} value={format.money(runningTotal(orders))} /> : null}
      </ResponsiveGrid>

      {counts.length > 0 ? (
        <View style={styles.pills}>
          {counts.map(({ status, count }) => (
            <Badge key={status} label={`${t(`summary.status.${status}`)} · ${count}`} tone={STATUS_TONE[status] ?? 'neutral'} />
          ))}
        </View>
      ) : null}

      {orders.length === 0 ? (
        retail ? null : <Empty message={t('summary.empty')} />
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

      {retail && sales ? <RecentSales sales={sales.recent} /> : null}
    </ScrollView>
  )
}

function Empty({ message }: { message: string }) {
  return (
    <View style={styles.empty}>
      <Monitor size={56} strokeWidth={1.25} color={theme.color.textFaint} />
      <Text tone="muted">{message}</Text>
    </View>
  )
}

/** The shift's latest paid sales, newest first. */
function RecentSales({ sales }: { sales: NonNullable<PosState['sales']>['recent'] }) {
  const { t } = useTranslation('display')
  const format = useFormatters()
  const methodLabel = usePaymentMethodLabel()
  if (sales.length === 0) return <Empty message={t('summary.noSales')} />
  return (
    <View style={styles.list}>
      <Text variant="heading">{t('summary.recentSales')}</Text>
      {sales.map((sale) => (
        <View key={sale.id} style={styles.row}>
          <View style={styles.flex}>
            <Text weight="semibold" style={styles.name} numberOfLines={1}>
              {methodCodes(sale.methods).map(methodLabel).join(' + ') || t('summary.sale')}
            </Text>
            <Text variant="caption" tone="muted">
              {format.time(sale.paidAt)} · {t('summary.items', { count: sale.itemCount })}
            </Text>
          </View>
          <Text weight="bold" style={styles.total}>
            {format.money(sale.total)}
          </Text>
        </View>
      ))}
    </View>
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
