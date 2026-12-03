import { RotateCcw } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { Button } from '@/shared/ui/Button'
import { PeriodPicker } from '@/shared/ui/PeriodPicker'
import { SegmentedControl } from '@/shared/ui/SegmentedControl'
import { Text } from '@/shared/ui/Text'
import { patchFilters, PRESETS, ROW_LIMITS, type Preset, type ReportFilters as Filters } from '../domain/reportFilters'

/** The report's period (presets or a custom range) and, in the same sheet, how many rows lists show and reset. */
export function ReportFilters({ filters, summary, onChange, onReset }: { filters: Filters; summary?: string; onChange: (next: Filters) => void; onReset: () => void }) {
  const { t } = useTranslation('report')
  const set = (patch: Partial<Filters>) => onChange(patchFilters(filters, patch))
  const presets = PRESETS.filter((p): p is Exclude<Preset, 'custom'> => p !== 'custom')

  return (
    <PeriodPicker
      title={t('filters.period')}
      options={presets.map((p) => ({ value: p as Preset, label: t(`filters.presets.${p}`) }))}
      value={filters.preset}
      onSelect={(preset) => set({ preset })}
      summary={summary}
      custom={{
        value: 'custom',
        label: t('filters.presets.custom'),
        startDate: filters.startDate,
        endDate: filters.endDate,
        fromLabel: t('filters.from'),
        toLabel: t('filters.to'),
        applyLabel: t('filters.apply'),
        doneLabel: t('filters.done'),
        onApply: (startDate, endDate) => set({ preset: 'custom', startDate, endDate })
      }}
    >
      <Text variant="label">{t('filters.rows')}</Text>
      <SegmentedControl options={ROW_LIMITS.map((n) => ({ value: String(n), label: String(n) }))} value={String(filters.limit)} onChange={(v) => set({ limit: Number(v) })} />
      <Button variant="ghost" size="sm" icon={RotateCcw} label={t('filters.reset')} onPress={onReset} />
    </PeriodPicker>
  )
}
