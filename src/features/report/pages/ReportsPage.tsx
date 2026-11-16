import { DashboardSkeleton } from '@/shared/ui/Skeleton'
import { LayoutDashboard, PackageSearch, Timer, BarChart3 as BarChart3Icon } from 'lucide-react-native'
import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { queryKey } from '@/shared/query/queryState'
import { theme } from '@/shared/theme/theme'
import { QueryBoundary } from '@/shared/ui/QueryBoundary'
import { Tabs } from '@/shared/ui/Tabs'
import { useLocationStore } from '@/features/location/store/useLocationStore'
import { AppScreen } from '@/features/shell/components/AppScreen'
import { ItemsTab } from '../components/ItemsTab'
import { OperationsTab } from '../components/OperationsTab'
import { OverviewTab, type ReportTab } from '../components/OverviewTab'
import { ReportFilters } from '../components/ReportFilters'
import { defaultFilters, isReady, rangeLabel, type ReportFilters as Filters } from '../domain/reportFilters'
import { reportService } from '../services/reportService'
import type { Report } from '../schemas'

/** The web's Reports page: period filters, then Overview / Items / Operations. */
export function ReportsPage() {
  const { t } = useTranslation('report')
  const format = useFormatters()
  const locationId = useLocationStore((s) => s.selectedLocationId)
  const loaded = useLocationStore((s) => s.loaded)
  const [filters, setFilters] = useState<Filters>(defaultFilters)
  const [tab, setTab] = useState<ReportTab>('overview')
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const scope = { filters, locationId, timezone }

  const state = useLiveQuery<Report>({
    cacheKey: queryKey(locationId ?? 'all', 'report', { p: filters.preset, s: filters.startDate, e: filters.endDate, l: filters.limit }),
    fetcher: () => reportService.report(scope),
    enabled: loaded && isReady(filters)
  })

  const subtitle = (state.data && rangeLabel(state.data.range, (d) => new Intl.DateTimeFormat(format.lang === 'es' ? 'es-MX' : 'en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(d))) || t('subtitle')

  return (
    <AppScreen icon={BarChart3Icon} hue="sky" title={t('title')} subtitle={subtitle} refreshing={state.refreshing} onRefresh={() => void state.refetch()}>
      <ReportFilters filters={filters} onChange={setFilters} onReset={() => setFilters(defaultFilters)} />
      <Tabs
        tabs={[
          { value: 'overview', label: t('tabs.overview'), icon: LayoutDashboard },
          { value: 'items', label: t('tabs.items'), icon: PackageSearch },
          { value: 'operations', label: t('tabs.operations'), icon: Timer }
        ]}
        value={tab}
        onChange={setTab}
      />
      <View style={styles.content}>
        <QueryBoundary state={state} skeleton={<DashboardSkeleton />} onRetry={() => void state.refetch()}>
          {(report) => (
            <>
              {tab === 'overview' ? <OverviewTab report={report} goTo={setTab} /> : null}
              {tab === 'items' ? <ItemsTab scope={scope} /> : null}
              {tab === 'operations' ? <OperationsTab report={report} scope={scope} /> : null}
            </>
          )}
        </QueryBoundary>
      </View>
    </AppScreen>
  )
}

const styles = StyleSheet.create({ content: { gap: theme.space.lg } })
