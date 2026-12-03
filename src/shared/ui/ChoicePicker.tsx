import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { Check, ChevronDown, type LucideIcon } from 'lucide-react-native'
import { withOpacity } from '../theme/color'
import { theme } from '../theme/theme'
import { SheetModal } from './SheetModal'
import { Text } from './Text'

/** Spacing of a list of ChoiceRows. */
export const choiceListStyle = { gap: theme.space.xs } as const

/**
 * The compact filter button: tinted icon tile, a small overline ("DATE"), what is chosen and an optional detail
 * ("· Nov 16"), and a chevron. Fits full width or half of a row.
 */
export function PickerTrigger({ icon: Icon, title, value, detail, onPress }: { icon: LucideIcon; title: string; value: string; detail?: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${title}: ${value}${detail ? `, ${detail}` : ''}`} style={({ pressed }) => [styles.trigger, pressed ? styles.pressed : null]}>
      <View style={styles.iconTile}>
        <Icon size={16} color={theme.color.primary} />
      </View>
      <View style={styles.flex}>
        <Text variant="label" weight="medium" numberOfLines={1} style={styles.overline}>
          {title.toUpperCase()}
        </Text>
        <Text weight="semibold" numberOfLines={1}>
          {value}
          {detail ? <Text variant="caption" tone="muted">{`  ·  ${detail}`}</Text> : null}
        </Text>
      </View>
      <ChevronDown size={16} color={theme.color.textMuted} />
    </Pressable>
  )
}

/** `short` is what the button shows when the label is long ("All" for "All products"). */
export type Choice<T extends string> = { value: T; label: string; short?: string; count?: number; dot?: string; icon?: LucideIcon }

/** One choice in a sheet: optional colour dot or icon, the label, an optional count, a check when chosen. */
export function ChoiceRow({ label, count, dot, icon: Icon, selected, onPress }: Omit<Choice<string>, 'value' | 'short'> & { selected: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="radio" accessibilityState={{ checked: selected }} style={({ pressed }) => [styles.row, selected ? styles.rowSelected : null, pressed && !selected ? styles.pressed : null]}>
      {dot ? <View style={[styles.dot, { backgroundColor: dot }]} /> : null}
      {Icon ? <Icon size={16} color={selected ? theme.color.primary : theme.color.textMuted} /> : null}
      <Text weight={selected ? 'semibold' : 'medium'} tone={selected ? 'primary' : 'secondary'} style={styles.flex}>
        {label}
      </Text>
      {count !== undefined ? (
        <View style={[styles.count, selected ? styles.countSelected : null]}>
          <Text variant="label" weight="semibold" style={{ color: selected ? theme.color.primary : theme.color.textMuted }}>
            {count}
          </Text>
        </View>
      ) : null}
      <View style={styles.check}>{selected ? <Check size={18} color={theme.color.primary} /> : null}</View>
    </Pressable>
  )
}

/** A filter with several choices: the compact button, and a sheet with the choices as a checked list (picking closes it). */
export function ChoicePicker<T extends string>({ icon, title, options, value, onChange, detail }: { icon: LucideIcon; title: string; options: readonly Choice<T>[]; value: T; onChange: (value: T) => void; detail?: string }) {
  const [open, setOpen] = useState(false)
  const current = options.find((o) => o.value === value)
  return (
    <>
      <PickerTrigger icon={icon} title={title} value={current?.short ?? current?.label ?? ''} detail={detail} onPress={() => setOpen(true)} />
      <SheetModal visible={open} title={title} onClose={() => setOpen(false)}>
        <View style={choiceListStyle}>
          {options.map((o) => (
            <ChoiceRow
              key={o.value}
              label={o.label}
              count={o.count}
              dot={o.dot}
              icon={o.icon}
              selected={o.value === value}
              onPress={() => {
                onChange(o.value)
                setOpen(false)
              }}
            />
          ))}
        </View>
      </SheetModal>
    </>
  )
}

const styles = StyleSheet.create({
  trigger: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space.sm,
    paddingHorizontal: theme.space.md,
    paddingVertical: theme.space.sm,
    borderRadius: theme.radius.card,
    borderWidth: theme.borderWidth,
    borderColor: theme.color.border,
    backgroundColor: theme.color.surface
  },
  pressed: { backgroundColor: theme.color.page },
  iconTile: { width: 34, height: 34, borderRadius: theme.radius.box, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.color.primaryTint, borderWidth: theme.borderWidth, borderColor: withOpacity(theme.color.primary, 0.2) },
  overline: { letterSpacing: 1.2, fontSize: 10 },
  flex: { flex: 1 },
  row: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: theme.space.md, paddingHorizontal: theme.space.md, borderRadius: theme.radius.box, borderWidth: theme.borderWidth, borderColor: 'transparent' },
  rowSelected: { backgroundColor: theme.color.primaryTint, borderColor: withOpacity(theme.color.primary, 0.25) },
  dot: { width: 10, height: 10, borderRadius: 5 },
  count: { minWidth: 24, height: 20, paddingHorizontal: 6, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: withOpacity(theme.color.text, 0.06) },
  countSelected: { backgroundColor: withOpacity(theme.color.primary, 0.15) },
  check: { width: 18, alignItems: 'center' }
})
