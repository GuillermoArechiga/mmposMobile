import { StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { AlertTriangle, CalendarClock, CheckCircle2, Info, Target, TrendingDown, TrendingUp, type LucideIcon } from 'lucide-react-native'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { theme } from '@/shared/theme/theme'
import { ProgressBar } from '@/shared/ui/ProgressBar'
import { SectionCard } from '@/shared/ui/SectionCard'
import { Text } from '@/shared/ui/Text'
import { toneColors, type Tone as UiTone } from '@/shared/ui/tone'
import { breakEvenVerdict, type Tile, type Tone } from '../domain/breakEven'
import type { BreakEven } from '../schemas'

const TONE: Record<Tone, { ui: UiTone; icon: LucideIcon }> = {
  good: { ui: 'success', icon: CheckCircle2 },
  warn: { ui: 'warning', icon: TrendingDown },
  bad: { ui: 'error', icon: AlertTriangle },
  neutral: { ui: 'neutral', icon: CalendarClock }
}

/** "Am I covering my costs?": verdict first, then the pace, then the working behind it. */
export function BreakEvenPanel({ data }: { data: BreakEven | null }) {
  const { t } = useTranslation('expenses')
  const format = useFormatters()
  const verdict = breakEvenVerdict(data)
  if (!data || !verdict || verdict.kind === 'noExpenses') return null // the page shows an empty state instead

  if (verdict.kind === 'noMargin') {
    return (
      <SectionCard title={t('breakEven.noMarginTitle')}>
        <View style={styles.warn}>
          <AlertTriangle size={20} color={toneColors('warning').fg} />
          <Text tone="secondary" style={styles.flex}>
            {t('breakEven.noMargin')}
          </Text>
        </View>
      </SectionCard>
    )
  }

  const { ui, icon: StatusIcon } = TONE[verdict.tone]
  const { fg, bg } = toneColors(ui)
  const whole = format.moneyWhole
  const signed = (v: number) => `${v >= 0 ? '+' : '−'}${whole(Math.abs(v))}`
  const neededHint =
    data.drawerExpensesTotal > 0
      ? t('breakEven.neededHintWithDrawer', { expenses: whole(data.expensesTotal), drawer: whole(data.drawerExpensesTotal) })
      : t('breakEven.neededHint', { expenses: whole(data.expensesTotal) })

  const tile = (tl: Tile) => {
    const good = (flag: boolean | undefined) => toneColors(flag ? 'success' : 'error').fg
    switch (tl.key) {
      case 'sold':
        return { icon: TrendingUp, label: t('breakEven.soldSoFar'), value: whole(tl.amount ?? 0), hint: t('breakEven.beforeTax') }
      case 'needed':
        return { icon: Target, label: t('breakEven.needed'), value: whole(tl.amount ?? 0), hint: neededHint }
      case 'result':
        return { icon: tl.positive ? TrendingUp : TrendingDown, label: t('breakEven.result'), value: signed(tl.amount ?? 0), color: good(tl.positive), hint: t('breakEven.resultHint') }
      case 'daily':
        return { icon: Target, label: t('breakEven.dailyGoal'), value: `${whole(tl.amount ?? 0)}${t('breakEven.perDay')}`, color: toneColors(tl.positive ? 'success' : 'warning').fg, hint: t('breakEven.dailyHint', { count: data.daysRemaining, avg: whole(data.averageDailyRevenue) }) }
      case 'orders':
        return { icon: CheckCircle2, label: t('breakEven.ordersToGo'), value: format.number(tl.count ?? 0), hint: t('breakEven.ordersHint', { ticket: format.money(data.averageTicket) }) }
      case 'forecast':
        return { icon: tl.positive ? TrendingUp : TrendingDown, label: t('breakEven.forecast'), value: signed(tl.amount ?? 0), color: good(tl.positive), hint: t('breakEven.forecastHint', { revenue: whole(data.projectedRevenue) }) }
    }
  }

  return (
    <SectionCard>
      <View style={[styles.chip, { backgroundColor: bg }]}>
        <StatusIcon size={13} color={fg} />
        <Text variant="caption" weight="semibold" style={{ color: fg }}>
          {t(`breakEven.status.${verdict.status}`)}
        </Text>
      </View>
      <Text variant="title">{t(`breakEven.headline.${verdict.headline.key}`, { amount: whole(verdict.headline.amount) })}</Text>
      <Text tone="secondary">{t('breakEven.progressLine', { sold: whole(data.revenue), target: whole(verdict.target), pct: format.percent(Math.min(100, data.coveredPct)) })}</Text>

      <View style={styles.bar}>
        <ProgressBar value={verdict.fill} tone={ui === 'neutral' ? 'neutral' : ui} height={12} />
        {verdict.expected !== null ? <View style={[styles.expected, { left: `${verdict.expected}%` }]} /> : null}
      </View>
      <View style={styles.scale}>
        <Text variant="label">{whole(0)}</Text>
        {verdict.expected !== null && !data.reached ? (
          <Text variant="label" tone="secondary" style={styles.flex}>
            {verdict.ahead ? t('breakEven.aheadOfPace') : t('breakEven.behindPace')} · {t('breakEven.expectedToday')}
          </Text>
        ) : (
          <View style={styles.flex} />
        )}
        <Text variant="label" weight="semibold">
          {whole(verdict.target)}
        </Text>
      </View>

      {verdict.tiles.map((tl) => {
        const m = tile(tl)
        const Icon = m.icon
        return (
          <View key={tl.key} style={styles.tile}>
            <View style={styles.tileLabel}>
              <Icon size={13} color={theme.color.textMuted} />
              <Text variant="caption" tone="muted">
                {m.label}
              </Text>
            </View>
            <Text variant="title" style={'color' in m && m.color ? { color: m.color } : undefined}>
              {m.value}
            </Text>
            <Text variant="caption" tone="muted">
              {m.hint}
            </Text>
          </View>
        )
      })}

      {data.marginSource !== 'MONTH' ? (
        <View style={[styles.warn, { backgroundColor: toneColors('warning').bg }]}>
          <Info size={14} color={toneColors('warning').fg} />
          <Text variant="caption" style={[styles.flex, { color: toneColors('warning').fg }]}>
            {t(`breakEven.marginSource.${data.marginSource}`)}
          </Text>
        </View>
      ) : null}

      <Text variant="caption" weight="semibold" tone="muted">
        {t('breakEven.howTitle')}
      </Text>
      <Text variant="caption" tone="secondary">
        {t('breakEven.howBody', { expenses: whole(data.expensesTotal), margin: format.percent(data.marginPct), target: whole(verdict.target) })}
      </Text>
      <Text variant="label">{t('breakEven.howNote')}</Text>
    </SectionCard>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  chip: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: theme.space.xs, paddingHorizontal: theme.space.md, paddingVertical: theme.space.xs, borderRadius: theme.radius.pill },
  bar: { justifyContent: 'center' },
  expected: { position: 'absolute', top: -3, bottom: -3, width: 2, borderRadius: 1, backgroundColor: theme.color.textSecondary },
  scale: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md },
  tile: { gap: theme.space.xs, padding: theme.space.md, borderRadius: theme.radius.field, backgroundColor: theme.color.page },
  tileLabel: { flexDirection: 'row', alignItems: 'center', gap: theme.space.xs },
  warn: { flexDirection: 'row', alignItems: 'flex-start', gap: theme.space.md, padding: theme.space.md, borderRadius: theme.radius.field }
})
