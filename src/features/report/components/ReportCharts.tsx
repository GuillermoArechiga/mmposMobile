import { View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { DonutChart } from '@/shared/charts/DonutChart'
import { LineChart, type LineRow } from '@/shared/charts/LineChart'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { usePaymentMethodLabel } from '@/shared/hooks/usePaymentMethodLabel'
import { theme } from '@/shared/theme/theme'
import { EmptyNote } from '@/shared/ui/EmptyNote'
import { RankedList, shareOfMax } from '@/shared/ui/RankedList'
import { SectionCard } from '@/shared/ui/SectionCard'
import { Text } from '@/shared/ui/Text'
import { methodColor } from '@/features/dashboard/components/TodayBreakdowns'
import { bucketLabel } from '../domain/reportFilters'
import type { Report } from '../schemas'

/** Net sales over the period as an area chart (touch a point for its amount and orders). */
export function SalesTrendChart({ rows, groupBy }: { rows: Report['salesTrend']; groupBy: string }) {
  const { t } = useTranslation('report')
  const format = useFormatters()
  const groupLabel = groupBy ? t(`filters.groupBy.${groupBy}`) : t('filters.groupBy.day')
  const data = rows.map((r) => ({ ...r, label: bucketLabel(r.bucket, format.lang) })) as unknown as LineRow[]
  return (
    <SectionCard title={t('sections.salesTrend')} subtitle={`${t('sections.groupedBy')} ${groupLabel.toLowerCase()}`}>
      {rows.length === 0 ? (
        <EmptyNote>{t('sections.noDataAvailable')}</EmptyNote>
      ) : (
        <LineChart
          rows={data}
          series={[{ key: 'netSales', color: theme.color.chart.subject, width: 2, area: true }]}
          height={220}
          formatY={format.moneyCompact}
          renderTooltip={(row) => (
            <>
              <Text variant="caption" tone="secondary" weight="medium">
                {row.label}
              </Text>
              <Text variant="caption" weight="semibold">
                {format.money(Number(row.netSales))}
              </Text>
              <Text variant="caption" tone="muted">
                {t('pagination.orders', format.count(Number(row.orderCount)))}
              </Text>
            </>
          )}
        />
      )}
    </SectionCard>
  )
}

/** How customers paid, as a donut. */
export function PaymentMethodsChart({ rows, action }: { rows: Report['paymentMethods']; action?: React.ReactNode }) {
  const { t } = useTranslation('report')
  const format = useFormatters()
  const label = usePaymentMethodLabel()
  return (
    <SectionCard title={t('sections.paymentMethods')} subtitle={t('sections.collectedTender')} action={action}>
      {rows.length === 0 ? (
        <EmptyNote>{t('sections.noDataAvailable')}</EmptyNote>
      ) : (
        <DonutChart parts={rows.map((r) => ({ key: r.method, label: label(r.method), value: r.total, color: methodColor(r.method) }))} formatValue={format.money} formatPercent={format.percent} />
      )}
    </SectionCard>
  )
}

/** Top sellers by units with rank, units, category and sales. */
export function TopItemsChart({ rows, limit = 8, subtitle, action }: { rows: { itemId: string; variationId: string | null; name: string; categoryName: string; quantity: number; netSales: number }[]; limit?: number; subtitle?: string | null; action?: React.ReactNode }) {
  const { t } = useTranslation('report')
  const format = useFormatters()
  const data = rows.slice(0, limit)
  const max = Math.max(0, ...data.map((r) => r.quantity))
  return (
    <SectionCard title={t('sections.topSellingItems')} subtitle={subtitle ?? t('sections.productMix')} action={action}>
      {data.length === 0 ? (
        <EmptyNote>{t('sections.noDataAvailable')}</EmptyNote>
      ) : (
        <RankedList
          items={data.map((r, i) => ({
            key: r.variationId ? `${r.itemId}-${r.variationId}` : `${r.itemId}-${i}`,
            name: r.name,
            value: `${format.number(r.quantity)} ${t('units', { count: r.quantity })}`,
            share: shareOfMax(r.quantity, max),
            meta: `${r.categoryName} · ${format.money(r.netSales)}`
          }))}
        />
      )}
    </SectionCard>
  )
}

/** Staff by sales as ranked bars. */
export function StaffSalesChart({ rows, title, subtitle }: { rows: Report['staffSales']; title?: string; subtitle?: string }) {
  const { t } = useTranslation('report')
  const format = useFormatters()
  const data = [...rows].sort((a, b) => b.netSales - a.netSales).slice(0, 10)
  const max = Math.max(0, ...data.map((r) => r.netSales))
  return (
    <SectionCard title={title ?? t('sections.staffSales')} subtitle={subtitle ?? t('sections.collectedByUser')}>
      {data.length === 0 ? (
        <EmptyNote>{t('sections.noDataAvailable')}</EmptyNote>
      ) : (
        <RankedList
          items={data.map((r, i) => ({
            key: r.id || `${r.name}-${i}`,
            name: r.name,
            value: format.money(r.netSales),
            share: shareOfMax(r.netSales, max),
            meta: `${t('pagination.orders', format.count(r.orderCount))} · ${format.money(r.averageTicket)} ${t('table.avg')}`
          }))}
        />
      )}
    </SectionCard>
  )
}

/** Generic "label + bar + figure" list (order status, busiest hours, cancellations by user). */
export function BarList({ title, subtitle, rows, emptyText, totalCount }: { title: string; subtitle?: string; rows: { key: string; name: string; value: number; valueText: string; meta?: string }[]; emptyText?: string; totalCount?: number }) {
  const { t } = useTranslation('report')
  const format = useFormatters()
  const max = Math.max(0, ...rows.map((r) => r.value))
  return (
    <SectionCard title={title} subtitle={subtitle} action={rows.length > 0 ? <Text variant="caption" tone="muted">{format.number(totalCount ?? rows.length)}</Text> : undefined}>
      {rows.length === 0 ? (
        <EmptyNote>{emptyText ?? t('sections.noDataAvailable')}</EmptyNote>
      ) : (
        <View>
          <RankedList items={rows.map((r) => ({ key: r.key, name: r.name, value: r.valueText, share: shareOfMax(r.value, max), meta: r.meta }))} />
        </View>
      )}
    </SectionCard>
  )
}
