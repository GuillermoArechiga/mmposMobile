import { useState, type ReactNode } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { CalendarDays, CalendarRange, Check, ChevronDown } from 'lucide-react-native'
import { withOpacity } from '../theme/color'
import { theme } from '../theme/theme'
import { Button } from './Button'
import { DateField, todayDay } from './DateField'
import { SheetModal } from './SheetModal'
import { Text } from './Text'

type Option<P extends string> = { value: P; label: string }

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
  const current = customOn && custom ? custom.label : (options.find((o) => o.value === value)?.label ?? '')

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
      <Pressable onPress={show} accessibilityRole="button" accessibilityLabel={`${title}: ${current}${summary ? `, ${summary}` : ''}`} style={({ pressed }) => [styles.trigger, pressed ? styles.pressed : null]}>
        <View style={styles.iconTile}>
          <CalendarDays size={18} color={theme.color.primary} />
        </View>
        <View style={styles.flex}>
          <Text variant="label" weight="medium" style={styles.overline}>
            {title.toUpperCase()}
          </Text>
          <Text weight="semibold" numberOfLines={1}>
            {current}
            {summary ? <Text variant="caption" tone="muted">{`  ·  ${summary}`}</Text> : null}
          </Text>
        </View>
        <ChevronDown size={18} color={theme.color.textMuted} />
      </Pressable>

      <SheetModal visible={open} title={title} onClose={() => setOpen(false)}>
        <View style={styles.list}>
          {options.map((o) => (
            <OptionRow key={o.value} label={o.label} selected={!draft.on && o.value === value} onPress={() => pick(o.value)} />
          ))}
          {custom ? <OptionRow label={custom.label} icon selected={draft.on} onPress={() => setDraft((d) => ({ ...d, on: true }))} /> : null}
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

function OptionRow({ label, selected, icon, onPress }: { label: string; selected: boolean; icon?: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="radio" accessibilityState={{ checked: selected }} style={({ pressed }) => [styles.row, selected ? styles.rowSelected : null, pressed && !selected ? styles.pressed : null]}>
      {icon ? <CalendarRange size={16} color={selected ? theme.color.primary : theme.color.textMuted} /> : null}
      <Text weight={selected ? 'semibold' : 'medium'} tone={selected ? 'primary' : 'secondary'} style={styles.flex}>
        {label}
      </Text>
      {selected ? <Check size={18} color={theme.color.primary} /> : null}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  trigger: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space.md,
    paddingHorizontal: theme.space.md,
    paddingVertical: theme.space.sm,
    borderRadius: theme.radius.card,
    borderWidth: theme.borderWidth,
    borderColor: theme.color.border,
    backgroundColor: theme.color.surface
  },
  pressed: { backgroundColor: theme.color.page },
  iconTile: { width: 40, height: 40, borderRadius: theme.radius.box, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.color.primaryTint, borderWidth: theme.borderWidth, borderColor: withOpacity(theme.color.primary, 0.2) },
  overline: { letterSpacing: 1.2, fontSize: 10 },
  flex: { flex: 1 },
  list: { gap: theme.space.xs },
  row: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: theme.space.md, paddingHorizontal: theme.space.md, borderRadius: theme.radius.box, borderWidth: theme.borderWidth, borderColor: 'transparent' },
  rowSelected: { backgroundColor: theme.color.primaryTint, borderColor: withOpacity(theme.color.primary, 0.25) },
  custom: { gap: theme.space.md, padding: theme.space.md, borderRadius: theme.radius.box, backgroundColor: theme.color.page },
  dates: { flexDirection: 'row', gap: theme.space.md },
  extra: { gap: theme.space.md, paddingTop: theme.space.lg, borderTopWidth: theme.borderWidth, borderTopColor: theme.color.border }
})
