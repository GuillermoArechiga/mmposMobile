import { StyleSheet, View } from 'react-native'
import Svg, { Line } from 'react-native-svg'
import { theme } from '../theme/theme'
import { Text } from '../ui/Text'

export type LegendEntry = { key: string; label: string; color: string; dashed?: boolean; value?: string }

/** Direct-labelled legend: a short line swatch (dashed where the series is), the name and optionally its latest value. */
export function Legend({ entries }: { entries: LegendEntry[] }) {
  return (
    <View style={styles.row}>
      {entries.map((entry) => (
        <View key={entry.key} style={styles.entry}>
          <Svg width={22} height={8}>
            <Line x1={1} x2={21} y1={4} y2={4} stroke={entry.color} strokeWidth={2} strokeLinecap="round" strokeDasharray={entry.dashed ? '4 3' : undefined} />
          </Svg>
          <Text variant="caption" tone="muted">
            {entry.label}
          </Text>
          {entry.value ? (
            <Text variant="caption" weight="semibold">
              {entry.value}
            </Text>
          ) : null}
        </View>
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', columnGap: theme.space.xl, rowGap: theme.space.sm },
  entry: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm }
})
