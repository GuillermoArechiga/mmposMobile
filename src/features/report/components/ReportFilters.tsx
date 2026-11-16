import { StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { Button } from '@/shared/ui/Button'
import { Card } from '@/shared/ui/Card'
import { Chip } from '@/shared/ui/Chip'
import { DateField } from '@/shared/ui/DateField'
import { SegmentedControl } from '@/shared/ui/SegmentedControl'
import { Text } from '@/shared/ui/Text'
import { theme } from '@/shared/theme/theme'
import { localDay } from '@/features/order/domain/orderFilters'
import { patchFilters, PRESETS, ROW_LIMITS, type ReportFilters as Filters } from '../domain/reportFilters'

/** Date presets (or a custom range), how many rows lists show, and reset. */
export function ReportFilters({ filters, onChange, onReset }: { filters: Filters; onChange: (next: Filters) => void; onReset: () => void }) {
  const { t } = useTranslation('report')
  const set = (patch: Partial<Filters>) => onChange(patchFilters(filters, patch))
  return (
    <Card>
      <View style={styles.wrap}>
        <View style={styles.presets}>
          {PRESETS.map((p) => (
            <Chip key={p} label={t(`filters.presets.${p}`)} selected={filters.preset === p} onPress={() => set({ preset: p })} />
          ))}
        </View>
        {filters.preset === 'custom' ? (
          <View style={styles.dates}>
            <DateField label={t('filters.from')} value={filters.startDate} maxDay={localDay()} closeLabel="OK" onChange={(startDate) => set({ startDate })} />
            <DateField label={t('filters.to')} value={filters.endDate} maxDay={localDay()} closeLabel="OK" onChange={(endDate) => set({ endDate })} />
          </View>
        ) : null}
        <Text variant="label">{t('filters.rows')}</Text>
        <SegmentedControl options={ROW_LIMITS.map((n) => ({ value: String(n), label: String(n) }))} value={String(filters.limit)} onChange={(v) => set({ limit: Number(v) })} />
        <Button variant="ghost" label={`↺ ${t('filters.reset')}`} onPress={onReset} />
      </View>
    </Card>
  )
}

const styles = StyleSheet.create({
  wrap: { gap: theme.space.md },
  presets: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.space.sm },
  dates: { flexDirection: 'row', gap: theme.space.md }
})
