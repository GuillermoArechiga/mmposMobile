import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { ChevronDown, ChevronRight, Clock } from 'lucide-react-native'
import { extrasText } from '@/shared/format/extras'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { usePaymentMethodLabel } from '@/shared/hooks/usePaymentMethodLabel'
import { isAnsweredHere } from '@/shared/lan/rpc'
import { queryKey } from '@/shared/query/queryState'
import { theme } from '@/shared/theme/theme'
import { Badge } from '@/shared/ui/Badge'
import { DataList, type DataRow } from '@/shared/ui/DataList'
import { Pager } from '@/shared/ui/Pager'
import { ResponsiveGrid } from '@/shared/ui/ResponsiveGrid'
import { Text } from '@/shared/ui/Text'
import { toneColors } from '@/shared/ui/tone'
import { OrderStatusBadge } from '@/features/order/components/OrderStatusBadge'
import { isReady, topHours, type ReportFilters } from '../domain/reportFilters'
import { useReportText } from '../hooks/useReportText'
import { reportService } from '../services/reportService'
import type { Report, ReportOrder } from '../schemas'
import { OrderAuditTrail } from './OrderAuditTrail'
import { BarList, StaffSalesChart } from './ReportCharts'
import { ReportTable } from './ReportTable'

type Scope = { filters: ReportFilters; locationId: string | null; timezone: string }
type OrdersPage = { items: ReportOrder[]; total: number; page: number; pages: number }

/** Operations: shifts, cash expenses, busiest hours, order status, tables, recent orders (expandable with audit trail), staff, cancellations. */
export function OperationsTab({ report, scope }: { report: Report; scope: Scope }) {
  const { t } = useReportText()
  const format = useFormatters()
  const [page, setPage] = useState(1)
  const orders = useLiveQuery<OrdersPage>({
    cacheKey: queryKey(scope.locationId ?? 'all', 'reportOrders', { p: scope.filters.preset, s: scope.filters.startDate, e: scope.filters.endDate, page }),
    fetcher: () => reportService.orders(scope, page),
    enabled: isReady(scope.filters)
  })
  const { t: orderText } = useTranslation('orders')
  const money = (n: number) => format.money(n)
  const red = (text: string) => (
    <Text weight="semibold" style={styles.red}>
      {text}
    </Text>
  )

  return (
    <>
      {/* The desktop has these in its Shift page. */}
      {isAnsweredHere() ? null : (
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
            valueSub: `${format.number(r.paidOrders)} / ${t('kpi.totalOrders', format.count(r.totalOrders))}`,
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
      )}

      <ReportTable
        title={t('sections.drawerExpenses')}
        subtitle={t('sections.drawerExpensesSummary', { ...format.count(report.drawerExpenses.count), amount: money(report.drawerExpenses.total) })}
        emptyText={t('sections.noDrawerExpenses')}
        totalCount={report.drawerExpenses.count}
        rows={report.drawerExpenses.items}
        rowKey={(r) => r.id}
        columns={[
          { key: 'time', label: t('table.time'), width: 140, cell: (r) => format.dateTime(r.createdAt) },
          { key: 'concept', label: t('table.concept'), width: 220, cell: (r) => <TwoLines title={r.note || t('table.noNote')} detail={[r.userName, r.locationName].filter(Boolean).join(' · ')} /> },
          { key: 'total', label: t('table.total'), width: 110, right: true, cell: (r) => red(`−${money(r.amount)}`) }
        ]}
        card={(r) => ({ title: r.note || t('table.noNote'), subtitle: `${format.dateTime(r.createdAt)} · ${[r.userName, r.locationName].filter(Boolean).join(' · ')}`, value: red(`−${money(r.amount)}`) })}
      />

      <ResponsiveGrid minItem={300} max={3} gap={theme.space.lg}>
        <BarList
          title={t('sections.topHours')}
          subtitle={t('sections.peakSalesTimes')}
          rows={topHours(report.hourlySales).map((r) => ({ key: String(r.hour), name: r.label, value: r.netSales, valueText: money(r.netSales), meta: t('pagination.orders', format.count(r.orderCount)) }))}
        />
        <BarList
          title={t('sections.orderStatus')}
          subtitle={t('sections.operationalState')}
          rows={report.orderStatuses.map((r) => ({ key: r.status, name: orderText(`status.${r.status}`, { defaultValue: r.status.replace(/_/g, ' ') }), value: r.count, valueText: format.number(r.count), meta: money(r.total) }))}
        />
        {isAnsweredHere() || report.tableSales.length > 0 ? (
          <ReportTable
            title={t('sections.tableSales')}
            subtitle={t('sections.restaurantPerformance')}
            rows={report.tableSales}
            rowKey={(r) => r.id || r.name}
            columns={[
              { key: 'name', label: t('table.table'), width: 130, cell: (r) => <TwoLines title={r.name} detail={r.area} /> },
              { key: 'orders', label: t('table.orders'), width: 85, right: true, cell: (r) => format.number(r.orderCount) },
              { key: 'sales', label: t('table.sales'), width: 100, right: true, cell: (r) => money(r.netSales) },
              { key: 'avg', label: t('table.avg'), width: 100, right: true, cell: (r) => money(r.averageTicket) }
            ]}
            card={(r) => ({ title: r.name, subtitle: [r.area, t('pagination.orders', format.count(r.orderCount))].filter(Boolean).join(' · '), value: money(r.netSales), valueSub: `${t('table.avg')} ${money(r.averageTicket)}` })}
          />
        ) : null}
      </ResponsiveGrid>

      <RecentOrders data={orders.data} refreshing={orders.refreshing} onPage={setPage} />

      <ResponsiveGrid minItem={380} max={2} gap={theme.space.lg}>
        <StaffSalesChart rows={report.staffSales} />
        <BarList
          title={t('sections.cancellationsByUser')}
          subtitle={t('sections.whoCancelsMost')}
          emptyText={t('sections.noCancellations')}
          rows={report.cancellations.byUser.map((r) => ({ key: r.id || r.name, name: r.name, value: r.count, valueText: format.number(r.count), meta: money(r.total) }))}
        />
      </ResponsiveGrid>
      <ReportTable
        title={t('sections.cancellations')}
        subtitle={t('sections.cancellationsSummary', { ...format.count(report.cancellations.count), amount: money(report.cancellations.amount) })}
        emptyText={t('sections.noCancellations')}
        rows={report.cancellations.orders}
        rowKey={(r) => r.id}
        columns={[
          { key: 'time', label: t('table.time'), width: 140, cell: (r) => format.dateTime(r.canceledAt) },
          { key: 'by', label: t('table.canceledBy'), width: 150, cell: (r) => <TwoLines title={r.canceledByName} detail={r.tableName} /> },
          { key: 'reason', label: t('table.reason'), width: 170, cell: (r) => r.reason },
          { key: 'total', label: t('table.total'), width: 110, right: true, cell: (r) => red(money(r.total)) }
        ]}
        card={(r) => ({ title: r.canceledByName, subtitle: `${format.dateTime(r.canceledAt)}${r.tableName ? ` · ${r.tableName}` : ''}${r.reason ? ` — ${r.reason}` : ''}`, value: red(money(r.total)) })}
      />
    </>
  )
}

function RecentOrders({ data, refreshing, onPage }: { data: OrdersPage | null; refreshing: boolean; onPage: (page: number) => void }) {
  const { t } = useReportText()
  const format = useFormatters()
  const label = usePaymentMethodLabel()
  const [openId, setOpenId] = useState<string | null>(null)

  const toggle = (r: ReportOrder) => setOpenId((now) => (now === r.id ? null : r.id))
  const payments = (r: ReportOrder) => (r.paymentMethods.length ? r.paymentMethods.map(label).join(', ') : '—')
  const expanded = (r: ReportOrder) => (openId === r.id ? <ExpandedOrder order={r} /> : null)
  const arrow = (r: ReportOrder) => (openId === r.id ? <ChevronDown size={15} color={theme.color.textMuted} /> : <ChevronRight size={15} color={theme.color.textMuted} />)

  return (
    <>
      <ReportTable
        title={t('sections.recentOrders')}
        subtitle={t('sections.latestActivity')}
        totalCount={data?.total}
        rows={data?.items ?? []}
        rowKey={(r) => r.id}
        onPress={toggle}
        rowLabel={(r) => [r.tableName, r.userName, format.money(r.total)].filter(Boolean).join(', ')}
        expanded={expanded}
        columns={[
          {
            key: 'status',
            label: t('table.status'),
            width: 150,
            cell: (r) => (
              <View style={styles.status}>
                {arrow(r)}
                <OrderStatusBadge status={r.status} />
              </View>
            )
          },
          { key: 'order', label: t('table.order'), width: 150, cell: (r) => <TwoLines title={r.tableName || '—'} detail={r.userName} /> },
          { key: 'payment', label: t('table.payment'), width: 130, cell: payments },
          {
            key: 'total',
            label: t('table.total'),
            width: 100,
            right: true,
            cell: (r) => (
              <Text weight="semibold" style={styles.right}>
                {format.money(r.total)}
              </Text>
            )
          },
          { key: 'time', label: t('table.time'), width: 140, cell: (r) => format.dateTime(r.createdAt) }
        ]}
        card={(r) => ({
          title: (
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: openId === r.id }} onPress={() => toggle(r)} style={styles.orderHead}>
              {arrow(r)}
              <View style={styles.flex}>
                <Text weight="medium">{r.tableName || '—'}</Text>
                <Text variant="caption" tone="muted">
                  {r.userName} · {payments(r)}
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
          extra: expanded(r)
        })}
      />
      {data ? (
        <Pager
          page={data.page}
          pages={data.pages}
          label={t('pagination.page', { page: data.page, pages: data.pages })}
          caption={t('pagination.orders', format.count(data.total))}
          onSelect={onPage}
          disabled={refreshing}
        />
      ) : null}
    </>
  )
}

function ExpandedOrder({ order }: { order: ReportOrder }) {
  const { t } = useReportText()
  const format = useFormatters()
  return (
    <View style={styles.expanded}>
      <ResponsiveGrid minItem={320} max={2} gap={theme.space.lg}>
        <View style={styles.lines}>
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
                  {item.modifiers.length > 0 ? (
                    <Text variant="caption" tone="muted">
                      {extrasText(item.modifiers, format.money)}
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
          {order.discount > 0 ? (
            <View style={styles.orderHead}>
              <Text style={styles.flex}>{t('orders:itemsTable.discount')}</Text>
              <Text variant="money" style={{ fontSize: theme.fontSize.base }}>
                −{format.money(order.discount)}
              </Text>
            </View>
          ) : null}
        </View>
        <OrderAuditTrail auditLogs={order.auditLogs} />
      </ResponsiveGrid>
    </View>
  )
}

function TwoLines({ title, detail }: { title: string; detail: string }) {
  return (
    <View>
      <Text weight="medium" numberOfLines={2}>
        {title}
      </Text>
      {detail ? (
        <Text variant="label" numberOfLines={1}>
          {detail}
        </Text>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  lines: { gap: theme.space.md },
  status: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm },
  right: { textAlign: 'right' },
  red: { color: theme.color.error, textAlign: 'right' },
  shiftTitle: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: theme.space.sm },
  orderHead: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm, flex: 1 },
  orderRight: { alignItems: 'flex-end', gap: theme.space.xs },
  flex: { flex: 1 },
  expanded: { gap: theme.space.md, padding: theme.space.md, borderRadius: theme.radius.field, backgroundColor: theme.color.page },
  struck: { textDecorationLine: 'line-through' }
})
