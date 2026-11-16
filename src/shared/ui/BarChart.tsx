import { StyleSheet, View } from 'react-native'
import { theme } from '../theme/theme'
import { Text } from './Text'

export type Bar = { key: string; label: string; value: number }

/**
 * Minimal vertical bar chart (no chart dependency): bars scale to the largest
 * value, labels show every `labelEvery`-th bar so 24 hours stay legible.
 */
export function BarChart({ bars, height = 96, labelEvery = 1 }: { bars: Bar[]; height?: number; labelEvery?: number }) {
  const max = Math.max(1, ...bars.map((b) => b.value))
  return (
    <View>
      <View style={[styles.plot, { height }]}>
        {bars.map((bar) => (
          <View key={bar.key} style={styles.slot}>
            <View
              style={[
                styles.bar,
                { height: Math.max(bar.value > 0 ? 3 : 0, (bar.value / max) * height) }
              ]}
            />
          </View>
        ))}
      </View>
      <View style={styles.labels}>
        {bars.map((bar, index) => (
          <View key={bar.key} style={styles.slot}>
            {index % labelEvery === 0 ? (
              <Text variant="label" style={styles.label} numberOfLines={1}>
                {bar.label}
              </Text>
            ) : null}
          </View>
        ))}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  plot: { flexDirection: 'row', alignItems: 'flex-end', gap: 2 },
  slot: { flex: 1, alignItems: 'center', justifyContent: 'flex-end' },
  bar: { width: '100%', borderRadius: 2, backgroundColor: theme.color.primary },
  labels: { flexDirection: 'row', gap: 2, marginTop: theme.space.xs },
  label: { fontSize: 9 }
})
