import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { ChevronDown } from 'lucide-react-native'
import { theme } from '../theme/theme'
import { ChoiceRow, choiceListStyle } from './ChoicePicker'
import { SheetModal } from './SheetModal'
import { Text } from './Text'

type Option<T extends string> = { value: T; label: string }

/** A field that picks one value from a list in a sheet (category, role, location...). */
export function SelectField<T extends string>({
  label,
  value,
  options,
  onChange,
  placeholder,
  error
}: {
  label: string
  value: T | null
  options: readonly Option<T>[]
  onChange: (value: T) => void
  placeholder?: string
  error?: string | null
}) {
  const [open, setOpen] = useState(false)
  const selected = options.find((o) => o.value === value)
  return (
    <View style={styles.wrap}>
      <Text variant="label">{label}</Text>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityValue={{ text: selected?.label ?? placeholder }}
        style={[styles.field, error ? { borderColor: theme.color.error } : null]}
      >
        <Text tone={selected ? 'default' : 'muted'} style={styles.value} numberOfLines={1}>
          {selected?.label ?? placeholder ?? '—'}
        </Text>
        <ChevronDown size={16} color={theme.color.textSecondary} />
      </Pressable>
      {error ? (
        <Text variant="caption" tone="error">
          {error}
        </Text>
      ) : null}
      <SheetModal visible={open} title={label} onClose={() => setOpen(false)}>
        <View style={choiceListStyle}>
          {options.map((option) => (
            <ChoiceRow
              key={option.value}
              label={option.label}
              selected={option.value === value}
              onPress={() => {
                onChange(option.value)
                setOpen(false)
              }}
            />
          ))}
        </View>
      </SheetModal>
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { gap: theme.space.xs },
  field: {
    minHeight: theme.touch.button,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space.md,
    paddingHorizontal: theme.space.lg,
    borderRadius: theme.radius.field,
    borderWidth: theme.borderWidth,
    borderColor: theme.color.neutral,
    backgroundColor: theme.color.surface
  },
  value: { flex: 1 }
})
