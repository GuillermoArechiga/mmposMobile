import { StyleSheet, View } from 'react-native'
import { theme } from '../theme/theme'
import { toneColors, type Tone } from './tone'

/** A horizontal progress/share bar. `value` is 0–100; the minimum visible width keeps tiny shares readable. */
export function ProgressBar({ value, tone = 'primary', height = 6, minWidth = 0 }: { value: number; tone?: Tone; height?: number; minWidth?: number }) {
  const pct = Math.max(minWidth, Math.min(100, Number.isFinite(value) ? value : 0))
  return (
    <View style={[styles.track, { height }]} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(pct) }}>
      <View style={[styles.fill, { width: `${pct}%`, backgroundColor: tone === 'neutral' ? theme.color.textMuted : toneColors(tone).fg }]} />
    </View>
  )
}

const styles = StyleSheet.create({
  track: { flex: 1, borderRadius: theme.radius.pill, backgroundColor: theme.color.border, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: theme.radius.pill }
})
