import { Pressable, StyleSheet, View } from 'react-native'
import { ListFilter, Rows3 } from 'lucide-react-native'
import { theme } from '@/shared/theme/theme'
import { Card } from '@/shared/ui/Card'
import { ChoicePicker } from '@/shared/ui/ChoicePicker'
import { DateField, todayDay } from '@/shared/ui/DateField'
import { ResponsiveGrid } from '@/shared/ui/ResponsiveGrid'
import { Text } from '@/shared/ui/Text'
import { isSingleDay, MAIN_HISTORY_DAYS, patchFilters, PRESETS, ROW_LIMITS, type GroupBy, type Preset, type ReportFilters } from '../domain/reportFilters'
import { useReportText } from '../hooks/useReportText'

type Props = { filters: ReportFilters; onChange: (next: ReportFilters) => void }

/** The desktop's ReportFilters: every period in sight, then grouping and rows; the two dates of a custom period. */
export function DesktopReportFilters({ filters, onChange }: Props) {
  const { t } = useReportText()
  const set = (patch: Partial<ReportFilters>) => onChange(patchFilters(filters, patch))
  const choose = (preset: Preset) => {
    const today = todayDay()
    // A custom period starts on today: there is always an answer on screen while its dates are chosen.
    set(preset === 'custom' ? { preset, startDate: filters.startDate || today, endDate: filters.endDate || today } : { preset })
  }
  return (
    <Card style={styles.card}>
      <View style={styles.presets} accessibilityRole="radiogroup" accessibilityLabel={t('filters.period')}>
        {PRESETS.map((preset) => {
          const chosen = preset === filters.preset
          return (
            <Pressable key={preset} onPress={() => choose(preset)} accessibilityRole="radio" accessibilityState={{ checked: chosen }} style={({ pressed }) => [styles.preset, pressed ? styles.pressed : null, chosen ? styles.chosen : null]}>
              <Text variant="caption" weight="semibold" tone={chosen ? 'onPrimary' : 'default'}>
                {t(`filters.presets.${preset}`)}
              </Text>
            </Pressable>
          )
        })}
      </View>
      {filters.preset === 'custom' ? (
        <View style={styles.dates}>
          <DateField label={t('filters.from')} value={filters.startDate} maxDay={todayDay()} closeLabel={t('filters.done')} onChange={(startDate) => set({ startDate })} />
          <DateField label={t('filters.to')} value={filters.endDate} maxDay={todayDay()} closeLabel={t('filters.done')} onChange={(endDate) => set({ endDate })} />
        </View>
      ) : null}
      <ResponsiveGrid minItem={150} max={2}>
        {/* One day is always by hour. */}
        {isSingleDay(filters) ? null : (
          <ChoicePicker<GroupBy> icon={ListFilter} title={t('filters.group')} options={(['day', 'month'] as const).map((value) => ({ value, label: t(`filters.groupBy.${value}`) }))} value={filters.groupBy ?? 'day'} onChange={(groupBy) => set({ groupBy })} />
        )}
        <ChoicePicker icon={Rows3} title={t('filters.rows')} options={ROW_LIMITS.map((limit) => ({ value: String(limit), label: String(limit) }))} value={String(filters.limit)} onChange={(limit) => set({ limit: Number(limit) })} />
      </ResponsiveGrid>
      <Text variant="label">{t('mainAdmin:reports.history', { days: MAIN_HISTORY_DAYS })}</Text>
    </Card>
  )
}

const styles = StyleSheet.create({
  card: { gap: theme.space.md },
  presets: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.space.xs },
  preset: { minHeight: theme.touch.minTarget, justifyContent: 'center', paddingHorizontal: theme.space.lg, borderRadius: theme.radius.field },
  pressed: { backgroundColor: theme.color.page },
  chosen: { backgroundColor: theme.color.primary },
  dates: { flexDirection: 'row', gap: theme.space.md }
})
