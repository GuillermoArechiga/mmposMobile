import { Pressable, StyleSheet, View } from 'react-native'
import { theme } from '../theme/theme'
import { Text } from './Text'

type Option<T extends string> = { value: T; label: string }

/** Two to four mutually exclusive choices in one row (period, tab-like switches). */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange
}: {
  options: readonly Option<T>[]
  value: T
  onChange: (value: T) => void
}) {
  return (
    <View style={styles.row} accessibilityRole="tablist">
      {options.map((option) => {
        const selected = option.value === value
        return (
          <Pressable
            key={option.value}
            onPress={() => onChange(option.value)}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            style={[styles.item, selected ? styles.selected : null]}
          >
            <Text variant="caption" weight="semibold" tone={selected ? 'onPrimary' : 'secondary'}>
              {option.label}
            </Text>
          </Pressable>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    padding: theme.space.xs,
    gap: theme.space.xs,
    borderRadius: theme.radius.field,
    backgroundColor: theme.color.surface,
    borderWidth: theme.borderWidth,
    borderColor: theme.color.border
  },
  item: {
    flex: 1,
    minHeight: theme.touch.minTarget - 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: theme.radius.field - 2
  },
  selected: { backgroundColor: theme.color.primary }
})
