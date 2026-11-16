import { StyleSheet, View } from 'react-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { DateField } from '@/shared/ui/DateField'
import { SegmentedControl } from '@/shared/ui/SegmentedControl'
import { theme } from '@/shared/theme/theme'
import { DATE_PRESETS, localDay, presetOf, rangeForPreset, withBound, type DatePreset, type DateRange } from '../domain/orderFilters'

/** All / today / yesterday / a range: the backend filters by creation day, so changing it refetches. */
export function DateFilter({ range, onChange, disabled }: { range: DateRange; onChange: (range: DateRange) => void; disabled?: boolean }) {
  const { t } = useTranslation('orders')
  const [custom, setCustom] = useState(() => presetOf(range) === 'custom')
  const preset: DatePreset = custom ? 'custom' : presetOf(range)

  const choose = (next: DatePreset) => {
    if (disabled) return
    setCustom(next === 'custom')
    onChange(rangeForPreset(next, range))
  }

  return (
    <View style={styles.wrap}>
      <SegmentedControl options={DATE_PRESETS.map((p) => ({ value: p, label: p === 'all' ? t('dateFilter.allShort') : t(`dateFilter.${p}`) }))} value={preset} onChange={choose} />
      {preset === 'custom' ? (
        <View style={styles.dates}>
          <DateField label={t('dateFilter.from')} value={range.startDate} maxDay={localDay()} closeLabel={t('dateFilter.done', { defaultValue: 'OK' })} onChange={(day) => onChange(withBound(range, 'startDate', day))} />
          <DateField label={t('dateFilter.to')} value={range.endDate} maxDay={localDay()} closeLabel={t('dateFilter.done', { defaultValue: 'OK' })} onChange={(day) => onChange(withBound(range, 'endDate', day))} />
        </View>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { gap: theme.space.md },
  dates: { flexDirection: 'row', gap: theme.space.md }
})
