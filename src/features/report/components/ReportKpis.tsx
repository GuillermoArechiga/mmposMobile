import { StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { Banknote, Boxes, DollarSign, Receipt, ShoppingBag, Tags, TrendingUp, Users } from 'lucide-react-native'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { theme } from '@/shared/theme/theme'
import { Card } from '@/shared/ui/Card'
import { ChangeBadge } from '@/shared/ui/ChangeBadge'
import { KpiTile } from '@/shared/ui/KpiTile'
import { ResponsiveGrid } from '@/shared/ui/ResponsiveGrid'
import { Text } from '@/shared/ui/Text'
import { toneColors } from '@/shared/ui/tone'
import type { Report } from '../schemas'

/** The four "decide with this" numbers with their trend vs the previous period, then the contextual strip. */
export function ReportKpis({ report }: { report: Report }) {
  const { t } = useTranslation('report')
  const format = useFormatters()
  const { totals, profit, comparison, inventory, catalog } = report
  const withExpenses = profit.drawerExpenses > 0
  const trend = (value: number | undefined) =>
    comparison && value !== undefined ? (
      <View style={styles.trend}>
        <ChangeBadge value={value} format={format.percent} />
        <Text variant="label" numberOfLines={1} style={styles.trendText}>
          {t('kpi.vsPreviousPeriod')}
        </Text>
      </View>
    ) : null

  return (
    <>
      <ResponsiveGrid minItem={150} max={4}>
        <KpiTile icon={DollarSign} iconColor={toneColors('success').fg} label={t('kpi.netSales')} value={format.money(totals.netSales)} hint={t('kpi.gross', { amount: format.money(totals.grossSales) })} trend={trend(comparison?.netSalesChange)} />
        <KpiTile icon={Receipt} iconColor={theme.color.primary} label={t('kpi.paidOrders')} value={format.number(totals.paidOrders)} hint={t('kpi.totalOrders', { count: format.number(totals.totalOrders) })} trend={trend(comparison?.orderCountChange)} />
        <KpiTile icon={ShoppingBag} iconColor={theme.color.secondary} label={t('kpi.avgTicket')} value={format.money(totals.averageTicket)} hint={t('kpi.largest', { amount: format.money(totals.largestTicket) })} trend={trend(comparison?.averageTicketChange)} />
        <KpiTile
          icon={TrendingUp}
          iconColor={profit.netProfit < 0 ? toneColors('error').fg : theme.color.accent}
          label={withExpenses ? t('kpi.netProfit') : t('kpi.grossProfit')}
          value={format.money(profit.netProfit)}
          hint={withExpenses ? t('kpi.profitBreakdown', { gross: format.money(profit.grossProfit), pct: format.percent(profit.marginPct), expenses: format.money(profit.drawerExpenses) }) : t('kpi.margin', { pct: format.percent(profit.marginPct) })}
          trend={trend(comparison?.netProfitChange ?? comparison?.grossProfitChange)}
        />
      </ResponsiveGrid>
      <Card>
        <View style={styles.strip}>
          <Segment icon={Tags} color={theme.color.warning} value={format.money(totals.tax)} label={t('kpi.taxDiscounts')} hint={t('kpi.discounts', { amount: format.money(totals.discounts) })} />
          <Segment icon={Banknote} color={theme.color.error} value={withExpenses ? `−${format.money(profit.drawerExpenses)}` : format.money(0)} label={t('kpi.drawerExpenses')} hint={t('kpi.drawerExpenseCount', { count: format.number(profit.drawerExpenseCount) })} />
          <Segment icon={Receipt} color={theme.color.info} value={format.number(totals.pendingOrders)} label={t('kpi.pendingOrders')} hint={t('kpi.canceled', { count: format.number(totals.canceledOrders) })} />
          <Segment icon={Boxes} color={theme.color.accent} value={format.number(inventory.trackedItems)} label={t('kpi.inventory')} hint={t('kpi.lowStock', { count: format.number(inventory.lowStockCount) })} />
          <Segment icon={Tags} color={theme.color.primary} value={format.number(catalog.activeItems)} label={t('kpi.catalog')} hint={t('kpi.categories', { count: format.number(catalog.activeCategories) })} />
          <Segment icon={Users} color={theme.color.secondary} value={format.number(catalog.activeUsers)} label={t('kpi.staffLocations')} hint={t('kpi.locations', { count: format.number(catalog.activeLocations) })} />
        </View>
      </Card>
    </>
  )
}

function Segment({ icon: Icon, color, value, label, hint }: { icon: typeof Tags; color: string; value: string; label: string; hint: string }) {
  return (
    <View style={styles.segment}>
      <Icon size={18} color={color} />
      <View style={styles.flex}>
        <Text weight="bold">{value}</Text>
        <Text variant="caption" tone="secondary" numberOfLines={1}>
          {label}
        </Text>
        <Text variant="label" numberOfLines={1}>
          {hint}
        </Text>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  trend: { flexDirection: 'row', alignItems: 'center', gap: theme.space.xs },
  trendText: { flexShrink: 1 },
  strip: { gap: theme.space.lg },
  segment: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md },
  flex: { flex: 1 }
})
