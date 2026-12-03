import { Pressable, StyleSheet, View } from 'react-native'
import type { LucideIcon } from 'lucide-react-native'
import { withOpacity } from '../theme/color'
import { theme } from '../theme/theme'
import { Text } from './Text'

type Option<T extends string> = { value: T; label: string; icon?: LucideIcon }

/**
 * Two to four mutually exclusive choices (the web's Phone / Email switch): a sunken track with the chosen one raised
 * on a surface tile, its icon in the primary colour.
 */
export function SegmentedControl<T extends string>({ options, value, onChange }: { options: readonly Option<T>[]; value: T; onChange: (value: T) => void }) {
  return (
    <View style={styles.track} accessibilityRole="tablist">
      {options.map(({ value: v, label, icon: Icon }) => {
        const selected = v === value
        return (
          <Pressable key={v} onPress={() => onChange(v)} accessibilityRole="tab" accessibilityState={{ selected }} style={[styles.item, selected ? styles.selected : null]}>
            {Icon ? <Icon size={15} color={selected ? theme.color.primary : theme.color.textSubtle} /> : null}
            <Text variant="caption" weight="medium" numberOfLines={1} style={{ color: selected ? theme.color.text : theme.color.textSubtle }}>
              {label}
            </Text>
          </Pressable>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    gap: theme.space.xs,
    padding: theme.space.xs,
    borderRadius: theme.radius.box,
    borderWidth: theme.borderWidth,
    borderColor: withOpacity(theme.color.text, 0.1),
    backgroundColor: withOpacity(theme.color.chrome, 0.6)
  },
  item: { flex: 1, minHeight: 36, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: theme.space.sm, borderRadius: theme.radius.selector, paddingHorizontal: theme.space.sm },
  selected: { backgroundColor: theme.color.surface, borderWidth: theme.borderWidth, borderColor: withOpacity(theme.color.text, 0.1) }
})
