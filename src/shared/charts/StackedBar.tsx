import { StyleSheet, View } from 'react-native'
import { theme } from '../theme/theme'

export type StackedPart = { key: string; value: number; color: string }

/** One horizontal bar split into proportional parts with small gaps (payment mix). */
export function StackedBar({ parts, height = 12 }: { parts: StackedPart[]; height?: number }) {
  const total = parts.reduce((sum, p) => sum + Math.max(0, p.value), 0)
  if (total <= 0) return null
  return (
    <View style={[styles.bar, { height }]} accessibilityRole="image">
      {parts.map((part) => (
        <View key={part.key} style={{ flex: Math.max(0, part.value) / total, backgroundColor: part.color, borderRadius: 2 }} />
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', gap: 2, borderRadius: theme.radius.pill, overflow: 'hidden' }
})
