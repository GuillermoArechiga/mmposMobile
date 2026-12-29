import { DashboardSkeleton } from '@/shared/ui/Skeleton'
import { BarChart3 as BarChart3Icon } from 'lucide-react-native'
import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { isAnsweredHere } from '@/shared/lan/rpc'
import { queryKey } from '@/shared/query/queryState'
import { theme } from '@/shared/theme/theme'
import { QueryBoundary } from '@/shared/ui/QueryBoundary'
import { useLocationStore, useSectionLocation } from '@/features/location/store/useLocationStore'
import { AppScreen } from '@/features/shell/components/AppScreen'
import { DesktopReportFilters } from '../components/DesktopReportFilters'
import { ItemsTab } from '../components/ItemsTab'
import { KindMenu } from '../components/KindMenu'
import { OperationsTab } from '../components/OperationsTab'
import { OverviewTab, type ReportTab } from '../components/OverviewTab'
import { ReportFilters } from '../components/ReportFilters'
import { defaultFilters, isReady, mainFilters, rangeLabel, type ReportFilters as Filters } from '../domain/reportFilters'
import { useReportText } from '../hooks/useReportText'
import { reportService } from '../services/reportService'
import type { Report } from '../schemas'

/** The Reports page of the web and of the desktop (on a main POS): period filters, then Overview / Items / Operations. */
export function ReportsPage() {
  const { t } = useReportText()
  const format = useFormatters()
  const onMain = isAnsweredHere()
  // On a main POS, always its own.
  const locationId = useSectionLocation('reports')
  const loaded = useLocationStore((s) => s.loaded)
  const [filters, setFilters] = useState<Filters>(onMain ? mainFilters : defaultFilters)
  const [tab, setTab] = useState<ReportTab>('overview')
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const scope = { filters, locationId, timezone }

  const state = useLiveQuery<Report>({
    cacheKey: queryKey(locationId ?? 'all', 'report', { p: filters.preset, s: filters.startDate, e: filters.endDate, l: filters.limit, g: filters.groupBy }),
    fetcher: () => reportService.report(scope),
    enabled: loaded && isReady(filters)
  })

  const range = state.data ? rangeLabel(state.data.range, (d) => new Intl.DateTimeFormat(format.lang === 'es' ? 'es-MX' : 'en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(d)) : ''

  return (
    <AppScreen location="reports" icon={BarChart3Icon} hue="sky" title={t('title')} subtitle={(onMain && range) || t('subtitle')} onRefresh={() => state.refetch()}>
      {onMain ? (
        <DesktopReportFilters filters={filters} onChange={setFilters} />
      ) : (
        <ReportFilters filters={filters} summary={range} onChange={setFilters} onReset={() => setFilters(defaultFilters)} />
      )}
      <KindMenu value={tab} onChange={setTab} />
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
