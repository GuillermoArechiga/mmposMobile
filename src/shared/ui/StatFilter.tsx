import { Pressable, StyleSheet, View } from 'react-native'
import type { LucideIcon } from 'lucide-react-native'
import { withOpacity } from '../theme/color'
import { theme } from '../theme/theme'
import { Text } from './Text'
import { toneColors, type Tone } from './tone'

type Option<T extends string> = { value: T; label: string; count?: number; tone?: Tone; icon?: LucideIcon }

/**
 * Summary tiles that are also the filter: each shows its count and label, coloured by meaning when it has something
 * to report (e.g. "2 Out of stock" in red), and the chosen one is outlined. One tap answers "what needs attention?".
 */
export function StatFilter<T extends string>({ options, value, onChange }: { options: readonly Option<T>[]; value: T; onChange: (value: T) => void }) {
  return (
    <View style={styles.row} accessibilityRole="tablist">
      {options.map(({ value: v, label, count, tone = 'neutral', icon: Icon }) => {
        const selected = v === value
        const { fg } = toneColors(tone)
        const alive = tone !== 'neutral' && (count ?? 0) > 0
        const color = alive ? fg : theme.color.text
        return (
          <Pressable
            key={v}
            onPress={() => onChange(v)}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={`${label}${count !== undefined ? `: ${count}` : ''}`}
            style={({ pressed }) => [
              styles.tile,
              alive ? { backgroundColor: withOpacity(fg, 0.08) } : null,
              selected ? { borderColor: alive ? fg : theme.color.primary, backgroundColor: withOpacity(alive ? fg : theme.color.primary, 0.12) } : null,
              pressed && !selected ? styles.pressed : null
            ]}
          >
            <View style={styles.top}>
              {Icon ? <Icon size={14} color={alive ? fg : theme.color.textMuted} /> : null}
              <Text variant="money" style={{ color }}>
                {count ?? '—'}
              </Text>
            </View>
            <Text variant="caption" weight={selected ? 'semibold' : 'medium'} numberOfLines={1} style={{ color: selected ? color : theme.color.textSecondary }}>
              {label}
            </Text>
          </Pressable>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: theme.space.sm },
  tile: { flex: 1, minWidth: 0, gap: 2, paddingVertical: theme.space.md, paddingHorizontal: theme.space.md, borderRadius: theme.radius.card, borderWidth: theme.borderWidth, borderColor: theme.color.border, backgroundColor: theme.color.surface },
  top: { flexDirection: 'row', alignItems: 'center', gap: theme.space.xs },
  pressed: { backgroundColor: theme.color.page }
})
