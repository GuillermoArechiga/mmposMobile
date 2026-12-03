import { useMemo } from 'react'
import { StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { BarsChart, type BarDatum } from '@/shared/charts/BarsChart'
import { Legend } from '@/shared/charts/Legend'
import { LineChart, type LineRow } from '@/shared/charts/LineChart'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { theme } from '@/shared/theme/theme'
import { EmptyNote } from '@/shared/ui/EmptyNote'
import { SectionCard } from '@/shared/ui/SectionCard'
import { Text } from '@/shared/ui/Text'
import type { DayPace } from '@/features/report/schemas'
import { buildPaceRows, hourWindow, peakHour } from '../domain/todayModel'

const { subject: TODAY, reference: YESTERDAY, referenceDim: LAST_WEEK } = theme.color.chart

/** Running total of sales hour by hour: "am I ahead of yesterday at this time?" */
export function PaceChart({ pace, weekdayLabel }: { pace: DayPace; weekdayLabel: string }) {
  const { t } = useTranslation('reportToday')
  const format = useFormatters()
  const rows = useMemo(() => buildPaceRows(pace), [pace])
  const names = { today: t('pace.today'), yesterday: t('pace.yesterday'), lastWeek: weekdayLabel }
  const hasData = rows.some((r) => (r.today ?? 0) > 0 || (r.yesterday ?? 0) > 0 || (r.lastWeek ?? 0) > 0)
  const last = (key: 'today' | 'yesterday' | 'lastWeek') => [...rows].reverse().find((r) => r[key] !== null)?.[key] ?? 0
  const nowIndex = rows.findIndex((r) => r.hour === pace.currentHour)

  return (
    <SectionCard title={t('pace.title')} subtitle={t('pace.subtitle')}>
      {!hasData ? (
        <EmptyNote>{t('pace.empty')}</EmptyNote>
      ) : (
        <>
          <Legend
            entries={[
              { key: 'today', label: names.today, color: TODAY, value: format.moneyWhole(last('today')) },
              { key: 'yesterday', label: names.yesterday, color: YESTERDAY, value: format.moneyWhole(last('yesterday')) },
              { key: 'lastWeek', label: names.lastWeek, color: LAST_WEEK, dashed: true, value: format.moneyWhole(last('lastWeek')) }
            ]}
          />
          <LineChart
            rows={rows as unknown as LineRow[]}
            series={[
              { key: 'today', color: TODAY, width: 2.5 },
              { key: 'yesterday', color: YESTERDAY, width: 1.5 },
              { key: 'lastWeek', color: LAST_WEEK, width: 1.5, dashed: true }
            ]}
            height={260}
            formatY={format.moneyCompact}
            referenceIndex={nowIndex}
            renderTooltip={(row) => (
              <>
                <Text variant="caption" tone="secondary" weight="medium">
                  {row.label}
                </Text>
                {(['today', 'yesterday', 'lastWeek'] as const).map((key) =>
                  row[key] === null || row[key] === undefined ? null : (
                    <View key={key} style={styles.tipRow}>
                      <Text variant="caption" tone="muted">
                        {names[key]}
                      </Text>
                      <Text variant="caption" weight="semibold">
                        {format.money(Number(row[key]))}
                      </Text>
                    </View>
                  )
                )}
              </>
            )}
          />
        </>
      )}
    </SectionCard>
  )
}

/** Sales per hour of today, with the busiest hour called out. */
export function HourlyBars({ pace }: { pace: DayPace }) {
  const { t } = useTranslation('reportToday')
  const format = useFormatters()
  const [from, to] = hourWindow(pace)
  const peak = peakHour(pace.today)
  const bars: BarDatum[] = pace.today
    .filter((r) => r.hour >= from && r.hour <= to)
    .map((r) => ({
      key: String(r.hour),
      label: r.label,
      value: r.hour > pace.currentHour ? null : r.netSales,
      highlight: peak?.hour === r.hour
    }))
  const byHour = new Map(pace.today.map((r) => [String(r.hour), r]))

  return (
    <SectionCard title={t('hourly.title')} subtitle={peak ? t('hourly.peak', { hour: peak.label, amount: format.moneyWhole(peak.netSales) }) : t('hourly.subtitle')}>
      {!peak ? (
        <EmptyNote>{t('hourly.empty')}</EmptyNote>
      ) : (
        <BarsChart
          bars={bars}
          formatY={format.moneyCompact}
          renderTooltip={(bar) => (
            <>
              <Text variant="caption" tone="secondary" weight="medium">
                {bar.label}
              </Text>
              <Text variant="caption" weight="semibold">
                {format.money(bar.value ?? 0)}
              </Text>
              <Text variant="caption" tone="muted">
                {t('hourly.orders', { count: format.number(byHour.get(bar.key)?.orderCount ?? 0) })}
              </Text>
            </>
          )}
        />
      )}
    </SectionCard>
  )
}

const styles = StyleSheet.create({ tipRow: { flexDirection: 'row', justifyContent: 'space-between', gap: theme.space.lg } })
