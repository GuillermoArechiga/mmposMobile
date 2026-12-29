import { DashboardSkeleton } from '@/shared/ui/Skeleton'
import { LayoutDashboard, PackageSearch, Timer, BarChart3 as BarChart3Icon } from 'lucide-react-native'
import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { isAnsweredHere } from '@/shared/lan/rpc'
import { queryKey } from '@/shared/query/queryState'
import { theme } from '@/shared/theme/theme'
import { QueryBoundary } from '@/shared/ui/QueryBoundary'
import { SegmentedControl } from '@/shared/ui/SegmentedControl'
import { Tabs } from '@/shared/ui/Tabs'
import { Text } from '@/shared/ui/Text'
import { useLocationStore } from '@/features/location/store/useLocationStore'
import { AppScreen } from '@/features/shell/components/AppScreen'
import { ItemsTab } from '../components/ItemsTab'
import { OperationsTab } from '../components/OperationsTab'
import { OverviewTab, type ReportTab } from '../components/OverviewTab'
import { ReportFilters } from '../components/ReportFilters'
import { defaultFilters, isReady, MAIN_HISTORY_DAYS, rangeLabel, type ReportFilters as Filters } from '../domain/reportFilters'
import { reportService } from '../services/reportService'
import type { Report } from '../schemas'

/** The web's Reports page: period filters, then Overview / Items / Operations. */
export function ReportsPage() {
  const { t } = useTranslation('report')
  const format = useFormatters()
  const selectedId = useLocationStore((s) => s.selectedLocationId)
  // On a main POS the choice is the desktop's: its own location, or everything.
  const [ownScope, setOwnScope] = useState<'current' | 'all'>('current')
  const locationId = isAnsweredHere() && ownScope === 'all' ? null : selectedId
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

  const range = state.data ? rangeLabel(state.data.range, (d) => new Intl.DateTimeFormat(format.lang === 'es' ? 'es-MX' : 'en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(d)) : ''

  return (
    <AppScreen icon={BarChart3Icon} hue="sky" title={t('title')} subtitle={t('subtitle')} onRefresh={() => state.refetch()}>
      {isAnsweredHere() ? (
        <View style={styles.scope}>
          <SegmentedControl
            options={[
              { value: 'current', label: t('mainAdmin:reports.current') },
              { value: 'all', label: t('mainAdmin:reports.all') }
            ]}
            value={ownScope}
            onChange={setOwnScope}
          />
          <Text variant="caption" tone="muted">
            {t('mainAdmin:reports.history', { days: MAIN_HISTORY_DAYS })}
          </Text>
        </View>
      ) : null}
      <ReportFilters filters={filters} summary={range} onChange={setFilters} onReset={() => setFilters(defaultFilters)} />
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

const styles = StyleSheet.create({ content: { gap: theme.space.lg }, scope: { gap: theme.space.sm } })
