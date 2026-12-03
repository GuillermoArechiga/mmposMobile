import { useState, type ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { CalendarDays, CalendarRange } from 'lucide-react-native'
import { theme } from '../theme/theme'
import { Button } from './Button'
import { ChoiceRow, choiceListStyle, PickerTrigger } from './ChoicePicker'
import { DateField, todayDay } from './DateField'
import { SheetModal } from './SheetModal'

/** `short` is what the button shows when the label is too long for it ("All" for "All dates"). */
type Option<P extends string> = { value: P; label: string; short?: string }

type Custom<P extends string> = {
  value: P
  label: string
  startDate: string
  endDate: string
  fromLabel: string
  toLabel: string
  applyLabel: string
  doneLabel: string
  onApply: (startDate: string, endDate: string) => void
}

type Props<P extends string> = {
  /** Small caption on the button and the sheet's title ("Period"). */
  title: string
  options: readonly Option<P>[]
  value: P
  onSelect: (value: P) => void
  /** The dates the current choice covers ("Nov 10 – Nov 16, 2026"); hidden when empty. */
  summary?: string
  /** A "pick the days" choice: two dates and Apply, kept as a draft until applied. */
  custom?: Custom<P>
  /** More settings shown under the choices in the sheet (e.g. rows per list, reset). */
  children?: ReactNode
}

/**
 * The period filter: one compact button (what is chosen + the dates it covers) that opens a sheet with the presets as
 * a checked list. Presets apply at once and close the sheet; a custom range is drafted and applied in one step, so
 * half-picked ranges never fire a query.
 */
export function PeriodPicker<P extends string>({ title, options, value, onSelect, summary, custom, children }: Props<P>) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<{ on: boolean; start: string; end: string }>({ on: false, start: '', end: '' })
  const customOn = custom ? value === custom.value : false
  const chosen = options.find((o) => o.value === value)
  const current = customOn && custom ? custom.label : (chosen?.short ?? chosen?.label ?? '')

  const show = () => {
    const today = todayDay()
    setDraft({ on: customOn, start: custom?.startDate || today, end: custom?.endDate || today })
    setOpen(true)
  }
  const pick = (next: P) => {
    setDraft((d) => ({ ...d, on: false }))
    onSelect(next)
    setOpen(false)
  }
  const apply = () => {
    if (!custom) return
    const [start, end] = draft.start <= draft.end ? [draft.start, draft.end] : [draft.end, draft.start]
    custom.onApply(start, end)
    setOpen(false)
  }

  return (
    <>
      <PickerTrigger icon={CalendarDays} title={title} value={current} detail={summary} onPress={show} />

      <SheetModal visible={open} title={title} onClose={() => setOpen(false)}>
        <View style={choiceListStyle}>
          {options.map((o) => (
            <ChoiceRow key={o.value} label={o.label} selected={!draft.on && o.value === value} onPress={() => pick(o.value)} />
          ))}
          {custom ? <ChoiceRow label={custom.label} icon={CalendarRange} selected={draft.on} onPress={() => setDraft((d) => ({ ...d, on: true }))} /> : null}
        </View>

        {custom && draft.on ? (
          <View style={styles.custom}>
            <View style={styles.dates}>
              <DateField label={custom.fromLabel} value={draft.start} maxDay={todayDay()} closeLabel={custom.doneLabel} onChange={(start) => setDraft((d) => ({ ...d, start }))} />
              <DateField label={custom.toLabel} value={draft.end} maxDay={todayDay()} closeLabel={custom.doneLabel} onChange={(end) => setDraft((d) => ({ ...d, end }))} />
            </View>
            <Button label={custom.applyLabel} onPress={apply} />
          </View>
        ) : null}

        {children ? <View style={styles.extra}>{children}</View> : null}
      </SheetModal>
    </>
  )
}

const styles = StyleSheet.create({
  custom: { gap: theme.space.md, padding: theme.space.md, borderRadius: theme.radius.box, backgroundColor: theme.color.page },
  dates: { flexDirection: 'row', gap: theme.space.md },
  extra: { gap: theme.space.md, paddingTop: theme.space.lg, borderTopWidth: theme.borderWidth, borderTopColor: theme.color.border }
})
