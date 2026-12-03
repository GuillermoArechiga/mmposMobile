import { StyleSheet, View } from 'react-native'
import { useRouter } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { Target, Wallet } from 'lucide-react-native'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { theme } from '@/shared/theme/theme'
import { Button } from '@/shared/ui/Button'
import { ResponsiveGrid } from '@/shared/ui/ResponsiveGrid'
import { DeltaTile } from '@/shared/ui/DeltaTile'
import { ProgressBar } from '@/shared/ui/ProgressBar'
import { SectionCard } from '@/shared/ui/SectionCard'
import { Text } from '@/shared/ui/Text'
import { TextLink } from '@/shared/ui/TextLink'
import type { BreakEven } from '@/features/expense/schemas'
import type { DayPace, Report } from '@/features/report/schemas'
import { changePct, goalProgress, throughHour } from '../domain/todayModel'

/** "How is today going?": the day's sales, how it compares with the same hours of yesterday and last week, and the daily goal. */
export function TodayHero({ report, pace, breakEven, weekdayLabel }: { report: Report; pace: DayPace; breakEven: BreakEven | null; weekdayLabel: string }) {
  const { t } = useTranslation('reportToday')
  const format = useFormatters()
  const { totals } = report

  const now = pace.currentHour
  const today = throughHour(pace.today, now)
  const yesterday = throughHour(pace.yesterday, now)
  const lastWeek = throughHour(pace.lastWeek, now)

  return (
    <>
      <SectionCard>
        <Text variant="caption" tone="muted">
          {t('hero.salesToday')}
        </Text>
        <Text variant="display" numberOfLines={1} adjustsFontSizeToFit style={styles.figure}>
          {format.money(totals.netSales)}
        </Text>
        <Text tone="secondary">{t('hero.summary', { orders: format.number(totals.paidOrders), ticket: format.money(totals.averageTicket) })}</Text>
        <ResponsiveGrid minItem={140} max={2}>
          <DeltaTile
            label={t('hero.vsYesterday')}
            pct={changePct(today.sales, yesterday.sales)}
            formatPct={format.percent}
            noReference={t('hero.noReference')}
            hint={t('hero.byNow', { reference: format.moneyWhole(yesterday.sales), current: format.moneyWhole(today.sales) })}
          />
          <DeltaTile
            label={t('hero.vsLastWeek', { weekday: weekdayLabel })}
            pct={changePct(today.sales, lastWeek.sales)}
            formatPct={format.percent}
            noReference={t('hero.noReference')}
            hint={t('hero.byNow', { reference: format.moneyWhole(lastWeek.sales), current: format.moneyWhole(today.sales) })}
          />
        </ResponsiveGrid>
      </SectionCard>
      <DailyGoal report={report} breakEven={breakEven} />
    </>
  )
}

function DailyGoal({ report, breakEven }: { report: Report; breakEven: BreakEven | null }) {
  const { t } = useTranslation('reportToday')
  const format = useFormatters()
  const router = useRouter()
  const goExpenses = () => router.navigate('/manager/expenses' as never)

  const target = breakEven?.dailyRevenueTarget ?? null
  if (!breakEven || breakEven.fixedExpensesTotal === 0 || target === null) {
    return (
      <SectionCard>
        <View style={styles.empty}>
          <View style={styles.emptyIcon}>
            <Wallet size={17} color={theme.color.textSecondary} />
          </View>
          <Text weight="semibold">{t('goal.emptyTitle')}</Text>
          <Text variant="caption" tone="muted">
            {t('goal.emptyBody')}
          </Text>
          <Button variant="outline" label={t('goal.emptyCta')} onPress={goExpenses} />
        </View>
      </SectionCard>
    )
  }

  // The break-even is measured on sales before tax, so the goal is too.
  const sold = Math.max(0, report.totals.netSales - report.totals.tax)
  const { pct, reached, tone } = goalProgress(sold, target)

  return (
    <SectionCard>
      <View style={styles.goalHead}>
        <Target size={13} color={theme.color.textMuted} />
        <Text variant="caption" tone="muted">
          {t('goal.title')}
        </Text>
      </View>
      <Text variant="title">{format.moneyWhole(target)}</Text>
      <Text variant="caption" tone="muted">
        {t('goal.hint')}
      </Text>
      <View style={styles.goalLine}>
        <Text variant="caption" weight="semibold" tone={reached ? 'primary' : 'secondary'} style={styles.flex}>
          {reached ? t('goal.reached') : t('goal.progress', { sold: format.moneyWhole(sold), pct: format.percent(pct) })}
        </Text>
        {!reached ? (
          <Text variant="caption" tone="muted">
            {t('goal.toGo', { amount: format.moneyWhole(target - sold) })}
          </Text>
        ) : null}
      </View>
      <ProgressBar value={pct} tone={tone} height={10} />
      <View style={styles.goalFoot}>
        <Text variant="caption" tone="muted" style={styles.flex}>
          {breakEven.reached ? t('goal.monthCovered') : t('goal.month', { pct: format.percent(breakEven.coveredPct) })}
        </Text>
        <TextLink label={t('goal.details')} onPress={goExpenses} />
      </View>
    </SectionCard>
  )
}

const styles = StyleSheet.create({
  figure: { fontSize: theme.fontSize['3xl'] },
  empty: { gap: theme.space.sm, alignItems: 'flex-start' },
  emptyIcon: { width: 36, height: 36, borderRadius: theme.radius.field, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.color.page },
  goalHead: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm },
  goalLine: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md },
  goalFoot: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md, paddingTop: theme.space.md, borderTopWidth: theme.borderWidth, borderTopColor: theme.color.border },
  flex: { flex: 1 }
})
