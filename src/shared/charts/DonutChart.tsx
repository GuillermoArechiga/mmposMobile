import { StyleSheet, View } from 'react-native'
import Svg, { G, Path } from 'react-native-svg'
import { theme } from '../theme/theme'
import { Text } from '../ui/Text'
import { donutSegments } from './scale'

export type DonutPart = { key: string; label: string; value: number; color: string }

/** A donut with a direct-labelled legend (name, share and amount): identity never relies on colour alone. */
export function DonutChart({ parts, size = 170, formatValue, formatPercent }: { parts: DonutPart[]; size?: number; formatValue: (v: number) => string; formatPercent: (pct: number) => string }) {
  const total = parts.reduce((sum, p) => sum + Math.max(0, p.value), 0)
  const radius = size / 2
  const segments = donutSegments(parts.map((p) => p.value), radius, radius * 0.62, 2)
  return (
    <View style={styles.wrap}>
      <Svg width={size} height={size}>
        <G>
          {segments.map((d, i) => (d ? <Path key={parts[i].key} d={d} fill={parts[i].color} /> : null))}
        </G>
      </Svg>
      <View style={styles.legend}>
        {parts.map((p) => (
          <View key={p.key} style={styles.line}>
            <View style={[styles.swatch, { backgroundColor: p.color }]} />
            <Text variant="caption" numberOfLines={1} style={styles.name}>
              {p.label}
            </Text>
            <Text variant="caption" weight="semibold">
              {formatValue(p.value)}
            </Text>
            <Text variant="label" style={styles.pct}>
              {total > 0 ? formatPercent((p.value / total) * 100) : '—'}
            </Text>
          </View>
        ))}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: theme.space.lg },
  legend: { alignSelf: 'stretch', gap: theme.space.sm },
  line: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm },
  swatch: { width: 10, height: 10, borderRadius: 5 },
  name: { flex: 1 },
  pct: { width: 46, textAlign: 'right' }
})
