import { StyleSheet, View } from 'react-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { queryKey } from '@/shared/query/queryState'
import { paymentMethodKey } from '@/shared/format/paymentMethod'
import { theme } from '@/shared/theme/theme'
import { BarChart } from '@/shared/ui/BarChart'
import { Card } from '@/shared/ui/Card'
import { QueryBoundary } from '@/shared/ui/QueryBoundary'
import { Row } from '@/shared/ui/Row'
import { SectionHeader } from '@/shared/ui/SectionHeader'
import { SegmentedControl } from '@/shared/ui/SegmentedControl'
import { StatCard } from '@/shared/ui/StatCard'
import { Text } from '@/shared/ui/Text'
import { ManagerScreen } from '@/features/manager/components/ManagerScreen'
import { useManagerScope } from '@/features/manager/hooks/useManagerScope'
import { activeHours, changeTone } from '../domain/comparison'
import { DEFAULT_PERIOD, PERIODS, PERIOD_LABEL_KEY, isLivePeriod, type Period } from '../domain/periods'
import { todayService } from '../services/todayService'
import type { Summary } from '../schemas'

const LIVE_POLL_MS = 30_000

/** "Overview": the numbers an owner checks first, for today / yesterday / 7 days / this month. */
export function TodayPage() {
  const { t } = useTranslation()
  const [period, setPeriod] = useState<Period>(DEFAULT_PERIOD)
  const { locationId, ready, scope } = useManagerScope()

  const state = useLiveQuery<Summary>({
    cacheKey: queryKey(scope, 'summary', { period }),
    fetcher: () => todayService.getSummary(period, locationId),
    enabled: ready,
    pollMs: isLivePeriod(period) ? LIVE_POLL_MS : undefined
  })

  return (
    <ManagerScreen title={t('today:title')} refreshing={state.refreshing} onRefresh={() => void state.refetch()}>
      <SegmentedControl
        options={PERIODS.map((p) => ({ value: p, label: t(PERIOD_LABEL_KEY[p]) }))}
        value={period}
        onChange={setPeriod}
      />
      <QueryBoundary state={state} onRetry={() => void state.refetch()}>
        {(summary) => <SummaryContent summary={summary} />}
      </QueryBoundary>
    </ManagerScreen>
  )
}

function SummaryContent({ summary }: { summary: Summary }) {
  const { t } = useTranslation()
  const format = useFormatters()
  const { totals, profit, comparison } = summary

  const caption = (change: number | undefined) =>
    comparison && change !== undefined ? `${format.signedPercent(change)} ${t('today:vsPrevious')}` : null
  const tone = (change: number | undefined) => changeTone(comparison ? change : 0)

  const hours = activeHours(summary.hourlySales)
  const hasSales = totals.paidOrders > 0

  return (
    <>
      <View style={styles.grid}>
        <StatCard
          label={t('today:netSales')}
          value={format.money(totals.netSales)}
          caption={caption(comparison?.netSalesChange)}
          captionTone={tone(comparison?.netSalesChange)}
        />
        <StatCard
          label={t('today:orders')}
          value={format.number(totals.paidOrders, 0)}
          caption={caption(comparison?.orderCountChange)}
          captionTone={tone(comparison?.orderCountChange)}
        />
      </View>
      <View style={styles.grid}>
        <StatCard
          label={t('today:averageTicket')}
          value={format.money(totals.averageTicket)}
          caption={caption(comparison?.averageTicketChange)}
          captionTone={tone(comparison?.averageTicketChange)}
        />
        {profit.hasCost ? (
          <StatCard
            label={t('today:grossProfit')}
            value={format.money(profit.grossProfit)}
            caption={caption(comparison?.grossProfitChange)}
            captionTone={tone(comparison?.grossProfitChange)}
          />
        ) : null}
      </View>

      {!hasSales ? (
        <Text tone="muted" style={styles.empty}>
          {t('today:noSales')}
        </Text>
      ) : null}

      {hours.length > 1 ? (
        <Card>
          <View style={styles.section}>
            <SectionHeader title={t('today:hourly')} />
            <BarChart
              bars={hours.map((h) => ({ key: String(h.hour), label: String(h.hour), value: h.netSales }))}
              labelEvery={hours.length > 12 ? 3 : 1}
            />
          </View>
        </Card>
      ) : null}

      {summary.paymentMethods.length > 0 ? (
        <Card>
          <SectionHeader title={t('today:payments')} />
          {summary.paymentMethods.map((p) => {
            const key = paymentMethodKey(p.method)
            return (
              <Row
                key={p.method}
                title={key ? t(key) : p.method}
                subtitle={t('today:ordersOf', { count: p.orderCount })}
                right={<Text variant="money">{format.money(p.total)}</Text>}
              />
            )
          })}
        </Card>
      ) : null}

      {summary.topItems.length > 0 ? (
        <Card>
          <SectionHeader title={t('today:topProducts')} />
          {summary.topItems.map((item, index) => (
            <Row
              key={`${item.name}-${index}`}
              title={item.name}
              subtitle={t('today:units', { count: item.quantity })}
              right={<Text variant="money">{format.money(item.netSales)}</Text>}
            />
          ))}
        </Card>
      ) : null}

      {summary.staffSales.length > 0 ? (
        <Card>
          <SectionHeader title={t('today:staff')} />
          {summary.staffSales.map((person) => (
            <Row
              key={person.id || person.name}
              title={person.name}
              subtitle={t('today:ordersOf', { count: person.orderCount })}
              right={<Text variant="money">{format.money(person.netSales)}</Text>}
            />
          ))}
        </Card>
      ) : null}

      {summary.inventory.lowStockCount > 0 || summary.cancellations.count > 0 || profit.drawerExpenseCount > 0 ? (
        <Card>
          {summary.inventory.lowStockCount > 0 ? (
            <Row title={t('today:lowStock')} subtitle={t('today:lowStockCount', { count: summary.inventory.lowStockCount })} />
          ) : null}
          {summary.cancellations.count > 0 ? (
            <Row
              title={t('today:canceled')}
              subtitle={t('today:ordersOf', { count: summary.cancellations.count })}
              right={<Text variant="money">{format.money(summary.cancellations.amount)}</Text>}
            />
          ) : null}
          {profit.drawerExpenseCount > 0 ? (
            <Row
              title={t('today:drawerExpenses')}
              subtitle={t('today:ordersOf', { count: profit.drawerExpenseCount })}
              right={<Text variant="money">{format.money(-profit.drawerExpenses)}</Text>}
            />
          ) : null}
        </Card>
      ) : null}
    </>
  )
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.space.lg },
  section: { gap: theme.space.md },
  empty: { textAlign: 'center', paddingVertical: theme.space.lg }
})
