import { StyleSheet, View } from 'react-native'
import { Banknote, Boxes, DollarSign, Receipt, ShoppingBag, Tags, TrendingUp, Users, type LucideIcon } from 'lucide-react-native'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { withOpacity } from '@/shared/theme/color'
import { theme } from '@/shared/theme/theme'
import { Card } from '@/shared/ui/Card'
import { ChangeBadge } from '@/shared/ui/ChangeBadge'
import { ResponsiveGrid } from '@/shared/ui/ResponsiveGrid'
import { Text } from '@/shared/ui/Text'
import { useReportText } from '../hooks/useReportText'
import type { Report } from '../schemas'

/** The four "decide with this" numbers with their trend vs the previous period, then the contextual strip. */
export function ReportKpis({ report }: { report: Report }) {
  const { t } = useReportText()
  const format = useFormatters()
  const { totals, profit, comparison, inventory, catalog } = report
  return (
    <View style={styles.wrap}>
      <Overline text={t('kpi.keyMetrics')} />
      <ResponsiveGrid minItem={150} max={4}>
        <Figure icon={DollarSign} color={theme.color.success} label={t('kpi.netSales')} value={format.money(totals.netSales)} hint={t('kpi.gross', { amount: format.money(totals.grossSales) })} change={comparison?.netSalesChange} />
        <Figure icon={Receipt} color={theme.color.primary} label={t('kpi.paidOrders')} value={format.number(totals.paidOrders)} hint={t('kpi.totalOrders', format.count(totals.totalOrders))} change={comparison?.orderCountChange} />
        <Figure icon={ShoppingBag} color={theme.color.secondary} label={t('kpi.avgTicket')} value={format.money(totals.averageTicket)} hint={t('kpi.largest', { amount: format.money(totals.largestTicket) })} change={comparison?.averageTicketChange} />
        {/* Cash paid out of the drawer is not subtracted: it mostly pays for products whose cost is already in it. */}
        <Figure
          icon={TrendingUp}
          color={profit.grossProfit < 0 ? theme.color.error : theme.color.accent}
          label={t('kpi.grossProfit')}
          value={format.money(profit.grossProfit)}
          hint={profit.costedSalesPct < 100 ? t('kpi.costedShare', { pct: format.percent(profit.costedSalesPct) }) : t('kpi.margin', { pct: format.percent(profit.marginPct) })}
          change={comparison?.grossProfitChange}
        />
      </ResponsiveGrid>
      <Overline text={t('kpi.snapshot')} />
      <Card>
        <ResponsiveGrid minItem={260} max={3} gap={theme.space.lg}>
          <Segment icon={Tags} color={theme.color.warning} value={format.money(totals.tax)} label={t('kpi.taxDiscounts')} hint={t('kpi.discounts', { amount: format.money(totals.discounts) })} />
          <Segment icon={Banknote} color={theme.color.textMuted} value={format.money(profit.drawerExpenses)} label={t('kpi.drawerExpenses')} hint={t('kpi.drawerExpenseCount', format.count(profit.drawerExpenseCount))} />
          <Segment icon={Receipt} color={theme.color.info} value={format.number(totals.pendingOrders)} label={t('kpi.pendingOrders')} hint={t('kpi.canceled', format.count(totals.canceledOrders))} />
          <Segment icon={Boxes} color={theme.color.accent} value={format.number(inventory.trackedItems)} label={t('kpi.inventory')} hint={t('kpi.lowStock', format.count(inventory.lowStockCount))} />
          <Segment icon={Tags} color={theme.color.primary} value={format.number(catalog.activeItems)} label={t('kpi.catalog')} hint={t('kpi.categories', format.count(catalog.activeCategories))} />
          <Segment icon={Users} color={theme.color.secondary} value={format.number(catalog.activeUsers)} label={t('kpi.staffLocations')} hint={t('kpi.locations', format.count(catalog.activeLocations))} />
        </ResponsiveGrid>
      </Card>
    </View>
  )
}

const Overline = ({ text }: { text: string }) => (
  <Text variant="label" weight="semibold" style={styles.overline}>
    {text.toUpperCase()}
  </Text>
)

/** The desktop's KpiCard: its icon and the change, the figure, what it is and a detail. */
function Figure({ icon: Icon, color, label, value, hint, change }: { icon: LucideIcon; color: string; label: string; value: string; hint: string; change: number | undefined }) {
  const { t } = useReportText()
  const format = useFormatters()
  return (
    <Card style={styles.figure}>
      <View style={styles.figureTop}>
        <View style={[styles.icon, { backgroundColor: withOpacity(color, 0.12) }]}>
          <Icon size={20} color={color} />
        </View>
        {change !== undefined ? (
          <View style={styles.change}>
            <ChangeBadge value={change} format={format.percent} />
            <Text variant="label" numberOfLines={2} style={styles.changeText}>
              {t('kpi.vsPreviousPeriod')}
            </Text>
          </View>
        ) : null}
      </View>
      <View>
        <Text variant="title" weight="bold" numberOfLines={1} adjustsFontSizeToFit>
          {value}
        </Text>
        <Text variant="caption" tone="secondary">
          {label}
        </Text>
        <Text variant="label">{hint}</Text>
      </View>
    </Card>
  )
}

function Segment({ icon: Icon, color, value, label, hint }: { icon: LucideIcon; color: string; value: string; label: string; hint: string }) {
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
  wrap: { gap: theme.space.md },
  overline: { letterSpacing: 1.2 },
  figure: { flexGrow: 1, gap: theme.space.md },
  figureTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: theme.space.sm },
  icon: { width: 40, height: 40, borderRadius: theme.radius.box, alignItems: 'center', justifyContent: 'center' },
  change: { flex: 1, alignItems: 'flex-end' },
  changeText: { textAlign: 'right', fontSize: 10 },
  segment: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md },
  flex: { flex: 1 }
})
