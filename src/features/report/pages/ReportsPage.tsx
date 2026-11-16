import { useState } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { paymentMethodKey } from '@/shared/format/paymentMethod'
import { queryKey } from '@/shared/query/queryState'
import { theme } from '@/shared/theme/theme'
import { BarChart } from '@/shared/ui/BarChart'
import { Card } from '@/shared/ui/Card'
import { Chip } from '@/shared/ui/Chip'
import { QueryBoundary } from '@/shared/ui/QueryBoundary'
import { Row } from '@/shared/ui/Row'
import { SectionHeader } from '@/shared/ui/SectionHeader'
import { StatCard } from '@/shared/ui/StatCard'
import { Text } from '@/shared/ui/Text'
import { ManagerScreen } from '@/features/manager/components/ManagerScreen'
import { useManagerScope } from '@/features/manager/hooks/useManagerScope'
import { changeTone } from '@/features/today/domain/comparison'
import { REPORT_PERIODS, REPORT_PERIOD_LABEL_KEY, sharePercent, type ReportPeriod } from '../domain/periods'
import { reportService } from '../services/reportService'
import type { Report } from '../schemas'

/** "Reports": the web's reports (sales, profit, categories, locations, staff, inventory) for any period. */
export function ReportsPage() {
  const { t } = useTranslation('reports')
  const [period, setPeriod] = useState<ReportPeriod>('thisMonth')
  const { locationId, ready, scope } = useManagerScope()
  const state = useLiveQuery<Report>({
    cacheKey: queryKey(scope, 'report', { period }),
    fetcher: () => reportService.getReport(period, locationId),
    enabled: ready
  })

  return (
    <ManagerScreen title={t('title')} back refreshing={state.refreshing} onRefresh={() => void state.refetch()}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {REPORT_PERIODS.map((p) => (
          <Chip key={p} label={t(REPORT_PERIOD_LABEL_KEY[p])} selected={period === p} onPress={() => setPeriod(p)} />
        ))}
      </ScrollView>
      <QueryBoundary state={state} onRetry={() => void state.refetch()}>
        {(report) => <ReportContent report={report} />}
      </QueryBoundary>
    </ManagerScreen>
  )
}

function ReportContent({ report }: { report: Report }) {
  const { t } = useTranslation('reports')
  const format = useFormatters()
  const { totals, profit, comparison, inventory } = report
  const change = (value: number | undefined) =>
    comparison && value !== undefined ? `${format.signedPercent(value)} ${t('today:vsPrevious')}` : null
  const tone = (value: number | undefined) => changeTone(comparison ? value : 0)
  const categoryTotal = report.categorySales.reduce((sum, c) => sum + c.netSales, 0)

  return (
    <>
      <View style={styles.grid}>
        <StatCard label={t('netSales')} value={format.money(totals.netSales)} caption={change(comparison?.netSalesChange)} captionTone={tone(comparison?.netSalesChange)} />
        <StatCard label={t('orders')} value={format.number(totals.paidOrders, 0)} caption={change(comparison?.orderCountChange)} captionTone={tone(comparison?.orderCountChange)} />
      </View>
      <View style={styles.grid}>
        <StatCard label={t('grossSales')} value={format.money(totals.grossSales)} />
        <StatCard label={t('averageTicket')} value={format.money(totals.averageTicket)} caption={change(comparison?.averageTicketChange)} captionTone={tone(comparison?.averageTicketChange)} />
      </View>

      <Card>
        <SectionHeader title={t('breakdown')} />
        <Row title={t('discounts')} right={<Text>{format.money(-totals.discounts)}</Text>} />
        <Row title={t('tax')} right={<Text>{format.money(totals.tax)}</Text>} />
        <Row title={t('largestTicket')} right={<Text>{format.money(totals.largestTicket)}</Text>} />
        <Row
          title={t('canceled')}
          subtitle={t('today:ordersOf', { count: report.cancellations.count })}
          right={<Text>{format.money(report.cancellations.amount)}</Text>}
        />
      </Card>

      {profit.hasCost ? (
        <Card>
          <SectionHeader title={t('profit')} />
          <Row title={t('grossProfit')} subtitle={t('margin', { value: format.percent(profit.marginPct) })} right={<Text variant="money">{format.money(profit.grossProfit)}</Text>} />
          <Row title={t('drawerExpenses')} right={<Text>{format.money(-profit.drawerExpenses)}</Text>} />
          <Row title={t('netProfit')} right={<Text variant="money">{format.money(profit.netProfit)}</Text>} />
        </Card>
      ) : null}

      {report.salesTrend.length > 1 ? (
        <Card>
          <SectionHeader title={t('trend')} />
          <BarChart
            bars={report.salesTrend.map((p) => ({ key: p.bucket, label: p.bucket.slice(-5), value: p.netSales }))}
            labelEvery={Math.ceil(report.salesTrend.length / 6)}
          />
        </Card>
      ) : null}

      {report.paymentMethods.length > 0 ? (
        <Card>
          <SectionHeader title={t('payments')} />
          {report.paymentMethods.map((p) => {
            const key = paymentMethodKey(p.method)
            return <Row key={p.method} title={key ? t(key) : p.method} subtitle={t('today:ordersOf', { count: p.orderCount })} right={<Text variant="money">{format.money(p.total)}</Text>} />
          })}
        </Card>
      ) : null}

      {report.categorySales.length > 0 ? (
        <Card>
          <SectionHeader title={t('categories')} />
          {report.categorySales.slice(0, 10).map((c) => (
            <Row key={c.id || c.name} title={c.name} subtitle={`${format.percent(sharePercent(c.netSales, categoryTotal))} · ${t('today:units', { count: c.quantity })}`} right={<Text variant="money">{format.money(c.netSales)}</Text>} />
          ))}
        </Card>
      ) : null}

      {report.topItems.length > 0 ? (
        <Card>
          <SectionHeader title={t('topProducts')} />
          {report.topItems.map((item, index) => (
            <Row
              key={`${item.name}-${index}`}
              title={item.name}
              subtitle={[t('today:units', { count: item.quantity }), item.hasCost && item.marginPct !== null ? t('margin', { value: format.percent(item.marginPct) }) : null].filter(Boolean).join(' · ')}
              right={<Text variant="money">{format.money(item.netSales)}</Text>}
            />
          ))}
        </Card>
      ) : null}

      {report.locationSales.length > 1 ? (
        <Card>
          <SectionHeader title={t('locations')} />
          {report.locationSales.map((l) => (
            <Row key={l.id || l.name} title={l.name} subtitle={t('today:ordersOf', { count: l.orderCount })} right={<Text variant="money">{format.money(l.netSales)}</Text>} />
          ))}
        </Card>
      ) : null}

      {report.staffSales.length > 0 ? (
        <Card>
          <SectionHeader title={t('staff')} />
          {report.staffSales.map((p) => (
            <Row key={p.id || p.name} title={p.name} subtitle={`${t('today:ordersOf', { count: p.orderCount })} · ${t('averageShort', { value: format.money(p.averageTicket) })}`} right={<Text variant="money">{format.money(p.netSales)}</Text>} />
          ))}
        </Card>
      ) : null}

      <Card>
        <SectionHeader title={t('inventory')} />
        <Row title={t('inventoryValue')} right={<Text variant="money">{format.money(inventory.inventoryValue)}</Text>} />
        <Row title={t('trackedItems')} right={<Text>{format.number(inventory.trackedItems, 0)}</Text>} />
        <Row title={t('lowStock')} right={<Text>{format.number(inventory.lowStockCount, 0)}</Text>} />
        {inventory.reorderPriority.slice(0, 5).map((r) => (
          <Row key={r.id} title={r.name} subtitle={r.daysRemaining !== null ? t('daysLeft', { count: Math.round(r.daysRemaining) }) : r.locationName} right={<Text>{format.number(r.quantity, 3)}</Text>} />
        ))}
        {inventory.deadStock.length > 0 ? <Row title={t('deadStock')} subtitle={t('deadStockHint')} right={<Text>{format.number(inventory.deadStock.length, 0)}</Text>} /> : null}
      </Card>
    </>
  )
}

const styles = StyleSheet.create({
  chips: { gap: theme.space.md, paddingVertical: theme.space.xs },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.space.lg }
})
