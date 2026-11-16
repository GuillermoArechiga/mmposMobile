import { StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { StackedBar } from '@/shared/charts/StackedBar'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { usePaymentMethodLabel } from '@/shared/hooks/usePaymentMethodLabel'
import { theme } from '@/shared/theme/theme'
import { EmptyNote } from '@/shared/ui/EmptyNote'
import { RankedList, shareOfMax } from '@/shared/ui/RankedList'
import { SectionCard } from '@/shared/ui/SectionCard'
import { Text } from '@/shared/ui/Text'
import { toneColors } from '@/shared/ui/tone'
import type { Report } from '@/features/report/schemas'

// A fixed colour per payment method: identity never depends on rank.
const METHOD_COLORS: Record<string, string> = {
  CASH: theme.color.chart.cash,
  CARD: theme.color.chart.card,
  TRANSFER: theme.color.chart.transfer,
  WALLET: theme.color.chart.wallet
}
export const methodColor = (method: string): string => METHOD_COLORS[String(method).toUpperCase()] ?? theme.color.chart.other

/** How customers paid: one stacked bar and a direct-labelled legend. */
export function PaymentMix({ rows, salesTotal = 0 }: { rows: Report['paymentMethods']; salesTotal?: number }) {
  const { t } = useTranslation('reportToday')
  const format = useFormatters()
  const label = usePaymentMethodLabel()
  const total = rows.reduce((sum, r) => sum + r.total, 0)
  // Sales add up order totals, payments what was actually charged: when an order grew after it was paid,
  // the difference has no payment behind it.
  const unpaid = salesTotal - total
  const sorted = [...rows].sort((a, b) => b.total - a.total)

  return (
    <SectionCard title={t('payments.title')} subtitle={t('payments.subtitle', { amount: format.moneyWhole(total) })}>
      {sorted.length === 0 || total === 0 ? (
        <EmptyNote>{t('payments.empty')}</EmptyNote>
      ) : (
        <>
          <StackedBar parts={sorted.map((r) => ({ key: r.method, value: r.total, color: methodColor(r.method) }))} />
          <View style={styles.list}>
            {sorted.map((r) => (
              <View key={r.method} style={styles.line}>
                <View style={[styles.swatch, { backgroundColor: methodColor(r.method) }]} />
                <View style={styles.name}>
                  <Text numberOfLines={1}>{label(r.method)}</Text>
                  <Text variant="label">{t('payments.orders', { count: format.number(r.orderCount) })}</Text>
                </View>
                <Text variant="money" style={styles.amount}>
                  {format.money(r.total)}
                </Text>
                <Text variant="label" style={styles.pct}>
                  {format.percent((r.total / total) * 100)}
                </Text>
              </View>
            ))}
          </View>
          {unpaid > 0.005 ? (
            <Text variant="caption" style={[styles.unpaid, { color: toneColors('warning').fg, backgroundColor: toneColors('warning').bg }]}>
              {t('payments.unpaid', { amount: format.money(unpaid) })}
            </Text>
          ) : null}
        </>
      )}
    </SectionCard>
  )
}

export function TopProducts({ rows }: { rows: Report['topItems'] }) {
  const { t } = useTranslation('reportToday')
  const format = useFormatters()
  const max = Math.max(0, ...rows.map((r) => r.netSales))
  return (
    <SectionCard title={t('products.title')} subtitle={t('products.subtitle')}>
      {rows.length === 0 ? (
        <EmptyNote>{t('products.empty')}</EmptyNote>
      ) : (
        <RankedList
          items={rows.map((r) => ({
            key: `${r.itemId}:${r.variationId ?? ''}`,
            name: r.name,
            value: format.money(r.netSales),
            share: shareOfMax(r.netSales, max),
            meta: [t('products.units', { count: format.number(r.quantity) }), r.hasCost ? t('products.profit', { amount: format.money(r.grossProfit) }) : null]
              .filter(Boolean)
              .join(' · ')
          }))}
        />
      )}
    </SectionCard>
  )
}

type SalesRow = { id?: string; name: string; netSales: number; orderCount: number }

/** Ranked sales by category / staff / table / location. */
export function SalesList<T extends SalesRow>({
  title,
  subtitle,
  rows,
  emptyText,
  metaOf
}: {
  title: string
  subtitle?: string | null
  rows: T[]
  emptyText: string
  metaOf?: (row: T) => string
}) {
  const { t } = useTranslation('reportToday')
  const format = useFormatters()
  const max = Math.max(0, ...rows.map((r) => r.netSales))
  return (
    <SectionCard title={title} subtitle={subtitle}>
      {rows.length === 0 ? (
        <EmptyNote>{emptyText}</EmptyNote>
      ) : (
        <RankedList
          items={rows.map((r, i) => ({
            key: r.id || `${r.name}-${i}`,
            name: r.name,
            value: format.money(r.netSales),
            share: shareOfMax(r.netSales, max),
            meta: metaOf ? metaOf(r) : t('sales.orders', { count: format.number(r.orderCount) })
          }))}
        />
      )}
    </SectionCard>
  )
}

const styles = StyleSheet.create({
  list: { gap: theme.space.md },
  line: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md },
  swatch: { width: 10, height: 10, borderRadius: 2 },
  name: { flex: 1 },
  amount: { fontSize: theme.fontSize.base },
  pct: { width: 46, textAlign: 'right' },
  unpaid: { padding: theme.space.md, borderRadius: theme.radius.field }
})
