import { StyleSheet, View } from 'react-native'
import { theme } from '../theme/theme'
import { Card } from './Card'
import { Text } from './Text'
import { toneColors, type Tone } from './tone'

type Props = {
  label: string
  value: string
  /** Comparison line, e.g. "+12.5% vs previous period". */
  caption?: string | null
  captionTone?: Tone
}

/** One KPI: label, big tabular value and an optional comparison caption. */
export function StatCard({ label, value, caption, captionTone = 'neutral' }: Props) {
  return (
    <Card style={styles.card}>
      <Text variant="label">{label}</Text>
      <Text variant="money" style={styles.value} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      {caption ? (
        <Text variant="caption" style={{ color: captionTone === 'neutral' ? theme.color.textMuted : toneColors(captionTone).fg }}>
          {caption}
        </Text>
      ) : (
        <View style={styles.spacer} />
      )}
    </Card>
  )
}

const styles = StyleSheet.create({
  card: { flex: 1, gap: theme.space.xs, minWidth: 150 },
  value: { fontSize: theme.fontSize['2xl'] },
  spacer: { height: theme.fontSize.sm }
})
