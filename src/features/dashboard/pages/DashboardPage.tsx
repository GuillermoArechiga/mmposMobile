import { DashboardSkeleton } from '@/shared/ui/Skeleton'
import { LayoutDashboard as LayoutDashboardIcon , Radio } from 'lucide-react-native'
import { StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { queryKey } from '@/shared/query/queryState'
import { theme } from '@/shared/theme/theme'
import { QueryBoundary } from '@/shared/ui/QueryBoundary'
import { Text } from '@/shared/ui/Text'
import { toneColors } from '@/shared/ui/tone'
import { useLocationStore } from '@/features/location/store/useLocationStore'
import { AppScreen } from '@/features/shell/components/AppScreen'
import { TodayAttention } from '../components/TodayAttention'
import { PaymentMix, SalesList, TopProducts } from '../components/TodayBreakdowns'
import { HourlyBars, PaceChart } from '../components/TodayCharts'
import { TodayHero } from '../components/TodayHero'
import { TodayKpis } from '../components/TodayKpis'
import { TodayOrders } from '../components/TodayOrders'
import { TodayShifts } from '../components/TodayShifts'
import { dashboardService, type TodayData } from '../services/dashboardService'

const REFRESH_MS = 60_000

/**
 * The web's Statistics page: how today is going, how it compares with yesterday and last week, where the money
 * comes from, who is working and what needs attention. Refreshes itself every minute while on screen.
 */
export function DashboardPage() {
  const { t } = useTranslation('dashboard')
  const locationId = useLocationStore((s) => s.selectedLocationId)
  const loaded = useLocationStore((s) => s.loaded)

  const state = useLiveQuery<TodayData>({
    cacheKey: queryKey(locationId ?? 'all', 'today'),
    fetcher: () => dashboardService.getToday(locationId),
    enabled: loaded,
    pollMs: REFRESH_MS
  })

  return (
    <AppScreen icon={LayoutDashboardIcon} hue="emerald" title={t('title')} subtitle={t('subtitle')} refreshing={state.refreshing} onRefresh={() => void state.refetch()}>
      <QueryBoundary state={state} skeleton={<DashboardSkeleton />} onRetry={() => void state.refetch()}>
        {(data) => <TodayReport data={data} refreshing={state.refreshing} updatedAt={state.savedAt} />}
      </QueryBoundary>
    </AppScreen>
  )
}

function TodayReport({ data, refreshing, updatedAt }: { data: TodayData; refreshing: boolean; updatedAt: number | null }) {
  const { t } = useTranslation('reportToday')
  const { t: tReport } = useTranslation('report')
  const format = useFormatters()
  const { report, pace, breakEven, orders, ordersTotal } = data
  const weekdayLabel = format.weekday(pace.lastWeekDate)

  return (
    <>
      <View style={styles.status}>
        <Text weight="bold" style={styles.date}>
          {format.longDate(new Date())}
        </Text>
        <View style={[styles.live, { backgroundColor: toneColors('success').bg, opacity: refreshing ? 0.6 : 1 }]}>
          <Radio size={12} color={toneColors('success').fg} />
          <Text variant="label" weight="semibold" style={{ color: toneColors('success').fg }}>
            {t('live')}
          </Text>
        </View>
        {updatedAt ? (
          <Text variant="label">{t('updated', { time: format.time(updatedAt) })}</Text>
        ) : null}
      </View>

      <TodayHero report={report} pace={pace} breakEven={breakEven} weekdayLabel={weekdayLabel} />
      <TodayKpis report={report} />
      <PaceChart pace={pace} weekdayLabel={weekdayLabel} />
      <HourlyBars pace={pace} />
      <PaymentMix rows={report.paymentMethods} salesTotal={report.totals.netSales} />
      <TopProducts rows={report.topItems} />
      <SalesList
        title={t('categories.title')}
        subtitle={t('categories.subtitle')}
        rows={report.categorySales.slice(0, 6).map((r) => (r.name === 'Uncategorized' ? { ...r, name: t('categories.uncategorized') } : r))}
        emptyText={t('categories.empty')}
        metaOf={(r) => t('categories.units', { count: format.number(r.quantity) })}
      />
      <TodayShifts shifts={report.shiftSales} />
      <SalesList title={t('staff.title')} subtitle={t('staff.subtitle')} rows={report.staffSales.slice(0, 6)} emptyText={t('staff.empty')} />
      <TodayOrders orders={orders} total={ordersTotal} />
      <TodayAttention report={report} />
      {report.tableSales.length > 0 ? (
        <SalesList
          title={tReport('sections.tableSales')}
          subtitle={t('tables.subtitle')}
          rows={report.tableSales.slice(0, 6)}
          emptyText={t('tables.empty')}
          metaOf={(r) => `${r.area} · ${t('sales.orders', { count: format.number(r.orderCount) })}`}
        />
      ) : null}
      {report.locationSales.length > 1 ? (
        <SalesList title={t('locations.title')} subtitle={t('locations.subtitle')} rows={report.locationSales} emptyText={t('locations.empty')} />
      ) : null}
    </>
  )
}

const styles = StyleSheet.create({
  status: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: theme.space.md },
  date: { textTransform: 'capitalize' },
  live: { flexDirection: 'row', alignItems: 'center', gap: theme.space.xs, paddingHorizontal: theme.space.md, paddingVertical: theme.space.xs, borderRadius: theme.radius.pill }
})
