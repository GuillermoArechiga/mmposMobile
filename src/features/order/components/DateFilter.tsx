import { useTranslation } from 'react-i18next'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { PeriodPicker } from '@/shared/ui/PeriodPicker'
import { presetOf, rangeForPreset, type DatePreset, type DateRange } from '../domain/orderFilters'

/** All / today / yesterday / a range: the backend filters by creation day, so changing it refetches. */
export function DateFilter({ range, onChange }: { range: DateRange; onChange: (range: DateRange) => void }) {
  const { t } = useTranslation('orders')
  const format = useFormatters()
  const preset = presetOf(range)

  // "All dates" needs no dates under it; a one-day range reads as that day.
  const day = (value: string) => format.date(`${value}T12:00:00`)
  const end = range.endDate || range.startDate
  const summary = !range.startDate ? '' : end === range.startDate ? day(range.startDate) : `${day(range.startDate)} – ${day(end)}`

  return (
    <PeriodPicker<DatePreset>
      title={t('dateFilter.title')}
      options={[
        { value: 'all', label: t('dateFilter.all') },
        { value: 'today', label: t('dateFilter.today') },
        { value: 'yesterday', label: t('dateFilter.yesterday') }
      ]}
      value={preset}
      onSelect={(next) => onChange(rangeForPreset(next, range))}
      summary={summary}
      custom={{
        value: 'custom',
        label: t('dateFilter.custom'),
        startDate: range.startDate,
        endDate: end,
        fromLabel: t('dateFilter.from'),
        toLabel: t('dateFilter.to'),
        applyLabel: t('dateFilter.apply'),
        doneLabel: t('dateFilter.done'),
        onApply: (startDate, endDate) => onChange({ startDate, endDate })
      }}
    />
  )
}
