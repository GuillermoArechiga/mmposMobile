import { Pressable, ScrollView, StyleSheet, View } from 'react-native'
import type { LucideIcon } from 'lucide-react-native'
import { theme } from '../theme/theme'
import { Text } from './Text'

type Tab<T extends string> = { value: T; label: string; icon?: LucideIcon; count?: number }

/** The web's page tabs: icon + label on an underline; the active one in primary with a 2px bar. Scrolls if needed. */
export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: readonly Tab<T>[]; value: T; onChange: (value: T) => void }) {
  return (
    <View style={styles.rule}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.row} accessibilityRole="tablist">
        {tabs.map(({ value: v, label, icon: Icon, count }) => {
          const selected = v === value
          const color = selected ? theme.color.primary : theme.color.textSubtle
          return (
            <Pressable key={v} onPress={() => onChange(v)} accessibilityRole="tab" accessibilityState={{ selected }} style={[styles.tab, selected ? styles.active : null]}>
              {Icon ? <Icon size={15} color={color} /> : null}
              <Text variant="caption" weight={selected ? 'semibold' : 'medium'} style={{ color }}>
                {label}
              </Text>
              {count !== undefined ? (
                <View style={styles.count}>
                  <Text variant="label" weight="semibold">
                    {count}
                  </Text>
                </View>
              ) : null}
            </Pressable>
          )
        })}
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  rule: { borderBottomWidth: theme.borderWidth, borderBottomColor: theme.color.border },
  row: { gap: theme.space.xs },
  tab: { minHeight: theme.touch.minTarget, flexDirection: 'row', alignItems: 'center', gap: theme.space.sm, paddingHorizontal: theme.space.lg, borderBottomWidth: 2, borderBottomColor: 'transparent', marginBottom: -1 },
  active: { borderBottomColor: theme.color.primary },
  count: { paddingHorizontal: theme.space.sm, borderRadius: theme.radius.pill, backgroundColor: theme.color.surface }
})
