import { Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { withOpacity } from '../theme/color'
import { theme } from '../theme/theme'
import { Text } from './Text'

type Option<T extends string> = { value: T; label: string; count?: number }

/**
 * One scrolling row of small filter chips (each with an optional count), bleeding to the screen edges so it reads
 * as scrollable. Replaces wrapped rows of big chips that push the content down.
 */
export function FilterChips<T extends string>({ options, value, onChange }: { options: readonly Option<T>[]; value: T; onChange: (value: T) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.row} accessibilityRole="tablist">
      {options.map((o) => {
        const selected = o.value === value
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            style={({ pressed }) => [styles.chip, selected ? styles.selected : null, pressed && !selected ? styles.pressed : null]}
          >
            <Text variant="caption" weight={selected ? 'semibold' : 'medium'} tone={selected ? 'primary' : 'secondary'}>
              {o.label}
            </Text>
            {o.count !== undefined ? (
              <View style={[styles.count, selected ? styles.countSelected : null]}>
                <Text variant="label" weight="semibold" style={{ color: selected ? theme.color.primary : theme.color.textMuted }}>
                  {o.count}
                </Text>
              </View>
            ) : null}
          </Pressable>
        )
      })}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  bleed: { marginHorizontal: -theme.gutter, flexGrow: 0 },
  row: { paddingHorizontal: theme.gutter, gap: theme.space.sm },
  chip: { height: 34, flexDirection: 'row', alignItems: 'center', gap: theme.space.sm, paddingHorizontal: theme.space.md, borderRadius: theme.radius.pill, borderWidth: theme.borderWidth, borderColor: theme.color.border, backgroundColor: theme.color.surface },
  selected: { backgroundColor: theme.color.primaryTint, borderColor: withOpacity(theme.color.primary, 0.5) },
  pressed: { backgroundColor: theme.color.page },
  count: { minWidth: 20, height: 18, paddingHorizontal: 5, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: withOpacity(theme.color.text, 0.06) },
  countSelected: { backgroundColor: withOpacity(theme.color.primary, 0.15) }
})
