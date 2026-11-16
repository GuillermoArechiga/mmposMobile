import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { ChevronDown, ChevronRight, Clock } from 'lucide-react-native'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { usePaymentMethodLabel } from '@/shared/hooks/usePaymentMethodLabel'
import { queryKey } from '@/shared/query/queryState'
import { theme } from '@/shared/theme/theme'
import { Badge } from '@/shared/ui/Badge'
import { DataList, type DataRow } from '@/shared/ui/DataList'
import { Pager } from '@/shared/ui/Pager'
import { pageWindow } from '@/shared/ui/pageWindow'
import { Text } from '@/shared/ui/Text'
import { toneColors } from '@/shared/ui/tone'
import { OrderStatusBadge } from '@/features/order/components/OrderStatusBadge'
import { isReady, topHours, type ReportFilters } from '../domain/reportFilters'
import { reportService } from '../services/reportService'
import type { Report, ReportOrder } from '../schemas'
import { OrderAuditTrail } from './OrderAuditTrail'
import { BarList, StaffSalesChart } from './ReportCharts'

type Scope = { filters: ReportFilters; locationId: string | null; timezone: string }
type OrdersPage = { items: ReportOrder[]; total: number; page: number; pages: number }

/** Operations: shifts, cash expenses, busiest hours, order status, tables, recent orders (expandable with audit trail), staff, cancellations. */
export function OperationsTab({ report, scope }: { report: Report; scope: Scope }) {
  const { t } = useTranslation('report')
  const format = useFormatters()
  const [page, setPage] = useState(1)
  const orders = useLiveQuery<OrdersPage>({
    cacheKey: queryKey(scope.locationId ?? 'all', 'reportOrders', { p: scope.filters.preset, s: scope.filters.startDate, e: scope.filters.endDate, page }),
    fetcher: () => reportService.orders(scope, page),
    enabled: isReady(scope.filters)
  })
  const money = (n: number) => format.money(n)

  return (
    <>
      <DataList
        title={t('sections.shiftSales')}
        subtitle={t('sections.salesByShift')}
        rows={report.shiftSales.map((r): DataRow => ({
          key: r.id,
          title: (
            <View style={styles.shiftTitle}>
              <Clock size={14} color={theme.color.textMuted} />
              <Text weight="medium">{format.dateTime(r.openedAt)}</Text>
              <Badge label={r.status} tone={r.status === 'OPEN' ? 'success' : 'neutral'} />
            </View>
          ),
          subtitle: `${r.closedAt ? `→ ${format.dateTime(r.closedAt)} · ` : ''}${r.userName} · ${r.locationName}`,
          value: money(r.netSales),
          valueSub: `${format.number(r.paidOrders)} / ${t('kpi.totalOrders', { count: format.number(r.totalOrders) })}`,
          extra: (
            <Text variant="caption" tone="muted">
              {t('table.cash')}: {money(r.cashSales)} · {t('table.card')}: {money(r.cardSales)} · {t('table.expenses')}:{' '}
              <Text variant="caption" style={{ color: r.expenses > 0 ? toneColors('error').fg : theme.color.textMuted }}>
                {r.expenses > 0 ? `−${money(r.expenses)}` : money(0)}
              </Text>{' '}
              · {t('table.diff')}:{' '}
              <Text variant="caption" weight="semibold" style={{ color: r.difference === 0 ? theme.color.textMuted : toneColors(r.difference < 0 ? 'error' : 'success').fg }}>
                {money(r.difference)}
              </Text>
            </Text>
          )
        }))}
      />

      <DataList
        title={t('sections.drawerExpenses')}
        subtitle={t('sections.drawerExpensesSummary', { count: format.number(report.drawerExpenses.count), amount: money(report.drawerExpenses.total) })}
        emptyText={t('sections.noDrawerExpenses')}
        totalCount={report.drawerExpenses.count}
        rows={report.drawerExpenses.items.map((r) => ({
          key: r.id,
          title: r.note || t('table.noNote'),
          subtitle: `${format.dateTime(r.createdAt)} · ${[r.userName, r.locationName].filter(Boolean).join(' · ')}`,
          value: <Text variant="money" style={{ color: toneColors('error').fg, fontSize: theme.fontSize.base }}>−{money(r.amount)}</Text>
        }))}
      />

      <BarList
        title={t('sections.topHours')}
        subtitle={t('sections.peakSalesTimes')}
        rows={topHours(report.hourlySales).map((r) => ({ key: String(r.hour), name: r.label, value: r.netSales, valueText: money(r.netSales), meta: `${format.number(r.orderCount)} ${t('table.orders').toLowerCase()}` }))}
      />
      <BarList
        title={t('sections.orderStatus')}
        subtitle={t('sections.operationalState')}
        rows={report.orderStatuses.map((r) => ({ key: r.status, name: r.status.replace(/_/g, ' '), value: r.count, valueText: format.number(r.count), meta: money(r.total) }))}
      />
      {report.tableSales.length > 0 ? (
        <DataList
          title={t('sections.tableSales')}
          subtitle={t('sections.restaurantPerformance')}
          rows={report.tableSales.map((r) => ({ key: r.id || r.name, title: r.name, subtitle: `${r.area} · ${format.number(r.orderCount)} ${t('table.orders')}`, value: money(r.netSales), valueSub: `${t('table.avg')} ${money(r.averageTicket)}` }))}
        />
      ) : null}

      <RecentOrders data={orders.data} refreshing={orders.refreshing} onPage={setPage} />

      <StaffSalesChart rows={report.staffSales} title={t('sections.staffSales')} subtitle={t('sections.collectedByUser')} />
      <BarList
        title={t('sections.cancellationsByUser')}
        subtitle={t('sections.whoCancelsMost')}
        emptyText={t('sections.noCancellations')}
        rows={report.cancellations.byUser.map((r) => ({ key: r.id || r.name, name: r.name, value: r.count, valueText: format.number(r.count), meta: money(r.total) }))}
      />
      <DataList
        title={t('sections.cancellations')}
        subtitle={t('sections.cancellationsSummary', { count: format.number(report.cancellations.count), amount: money(report.cancellations.amount) })}
        emptyText={t('sections.noCancellations')}
        rows={report.cancellations.orders.map((r) => ({
          key: r.id,
          title: r.canceledByName,
          subtitle: `${format.dateTime(r.canceledAt)}${r.tableName ? ` · ${r.tableName}` : ''}${r.reason ? ` — ${r.reason}` : ''}`,
          value: <Text variant="money" style={{ color: toneColors('error').fg, fontSize: theme.fontSize.base }}>{money(r.total)}</Text>
        }))}
      />
    </>
  )
}

function RecentOrders({ data, refreshing, onPage }: { data: OrdersPage | null; refreshing: boolean; onPage: (page: number) => void }) {
  const { t } = useTranslation('report')
  const format = useFormatters()
  const label = usePaymentMethodLabel()
  const [openId, setOpenId] = useState<string | null>(null)

  const rows: DataRow[] = (data?.items ?? []).map((r) => {
    const open = openId === r.id
    return {
      key: r.id,
      title: (
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpenId(open ? null : r.id)} style={styles.orderHead}>
          {open ? <ChevronDown size={15} color={theme.color.textMuted} /> : <ChevronRight size={15} color={theme.color.textMuted} />}
          <View style={styles.flex}>
            <Text weight="medium">{r.tableName || '—'}</Text>
            <Text variant="caption" tone="muted">
              {r.userName} · {r.paymentMethods.length ? r.paymentMethods.map(label).join(', ') : '—'}
            </Text>
            <Text variant="caption" tone="muted">
              {format.dateTime(r.createdAt)}
            </Text>
          </View>
          <View style={styles.orderRight}>
            <Text variant="money" style={{ fontSize: theme.fontSize.base }}>
              {format.money(r.total)}
            </Text>
            <OrderStatusBadge status={r.status} />
          </View>
        </Pressable>
      ),
      extra: open ? <ExpandedOrder order={r} /> : null
    }
  })

  return (
    <>
      <DataList title={t('sections.recentOrders')} subtitle={t('sections.latestActivity')} totalCount={data?.total} rows={rows} />
      {data ? (
        <Pager
          caption={`${t('pagination.page', { page: data.page, pages: data.pages })} · ${t('pagination.orders', { count: data.total })}`}
          window={pageWindow(data.page, data.pages)}
          current={data.page}
          onSelect={onPage}
          disabled={refreshing}
        />
      ) : null}
    </>
  )
}

function ExpandedOrder({ order }: { order: ReportOrder }) {
  const { t } = useTranslation('report')
  const format = useFormatters()
  return (
    <View style={styles.expanded}>
      <View style={styles.orderHead}>
        <Text weight="semibold" style={styles.flex}>
          {t('sections.orderItems')}
        </Text>
        <Badge label={format.number(order.items.length)} tone="neutral" />
      </View>
      {order.items.length === 0 ? (
        <Text variant="caption" tone="muted">
          {t('sections.noItemsRecorded')}
        </Text>
      ) : (
        order.items.map((item) => (
          <View key={item.id} style={[styles.orderHead, item.deletedAt ? { opacity: 0.6 } : null]}>
            <View style={styles.flex}>
              <Text weight="medium" style={item.deletedAt ? styles.struck : undefined}>
                {item.name}
              </Text>
              {item.variationName ? (
                <Text variant="caption" tone="muted">
                  {item.variationName}
                </Text>
              ) : null}
              <Text variant="caption" tone="muted">
                {format.number(item.quantity)} × {format.money(item.unitPrice)}
              </Text>
            </View>
            <Text variant="money" style={{ fontSize: theme.fontSize.base }}>
              {format.money(item.total)}
            </Text>
          </View>
        ))
      )}
      <OrderAuditTrail auditLogs={order.auditLogs} />
    </View>
  )
}

const styles = StyleSheet.create({
  shiftTitle: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: theme.space.sm },
  orderHead: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm, flex: 1 },
  orderRight: { alignItems: 'flex-end', gap: theme.space.xs },
  flex: { flex: 1 },
  expanded: { gap: theme.space.md, padding: theme.space.md, borderRadius: theme.radius.field, backgroundColor: theme.color.page },
  struck: { textDecorationLine: 'line-through' }
})
