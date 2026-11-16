import { StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { Ban, Percent, Receipt, ShoppingBag, Ticket, TrendingUp } from 'lucide-react-native'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { theme } from '@/shared/theme/theme'
import { KpiTile } from '@/shared/ui/KpiTile'
import type { Report } from '@/features/report/schemas'

/** Six numbers that span the full width (two per row on a phone). */
export function TodayKpis({ report }: { report: Report }) {
  const { t } = useTranslation('reportToday')
  const format = useFormatters()
  const { totals, profit } = report
  const canceled = totals.canceledOrders > 0

  return (
    <View style={styles.grid}>
      <KpiTile
        icon={ShoppingBag}
        label={t('kpi.orders')}
        value={format.number(totals.paidOrders)}
        hint={totals.pendingOrders > 0 ? t('kpi.openNow', { count: totals.pendingOrders }) : t('kpi.noneOpen')}
      />
      <KpiTile icon={Ticket} label={t('kpi.avgTicket')} value={format.money(totals.averageTicket)} hint={t('kpi.largest', { amount: format.money(totals.largestTicket) })} />
      <KpiTile
        icon={TrendingUp}
        label={t('kpi.grossProfit')}
        value={profit.hasCost ? format.money(profit.grossProfit) : '—'}
        tone={profit.hasCost && profit.grossProfit < 0 ? 'error' : 'neutral'}
        hint={profit.hasCost ? t('kpi.margin', { pct: format.percent(profit.marginPct) }) : t('kpi.noCosts')}
      />
      <KpiTile
        icon={Percent}
        label={t('kpi.discounts')}
        value={format.money(totals.discounts)}
        hint={totals.grossSales > 0 ? t('kpi.ofSales', { pct: format.percent((totals.discounts / totals.grossSales) * 100) }) : null}
      />
      <KpiTile icon={Receipt} label={t('kpi.tax')} value={format.money(totals.tax)} hint={t('kpi.subtotal', { amount: format.money(totals.grossSales) })} />
      <KpiTile
        icon={Ban}
        iconColor={canceled ? theme.color.error : theme.color.textFaint}
        label={t('kpi.canceled')}
        value={format.number(totals.canceledOrders)}
        tone={canceled ? 'error' : 'neutral'}
        hint={canceled ? format.money(report.cancellations.amount) : t('kpi.noneCanceled')}
      />
    </View>
  )
}

const styles = StyleSheet.create({ grid: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.space.md } })
