import { StyleSheet, View } from 'react-native'
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react-native'
import { theme } from '../theme/theme'
import { Text } from './Text'
import { toneColors } from './tone'

type Props = {
  label: string
  /** Signed percent change; null = nothing to compare with. */
  pct: number | null
  formatPct: (abs: number) => string
  noReference: string
  /** Small line under the figure ("by now: $1,200 vs $900"). */
  hint?: string | null
}

/** A comparison: arrow + signed percent, coloured by direction and never by colour alone (arrow and sign say it too). */
export function DeltaTile({ label, pct, formatPct, noReference, hint }: Props) {
  const flat = pct !== null && Math.abs(pct) < 0.05
  const up = pct !== null && pct > 0
  const Icon = pct === null || flat ? Minus : up ? ArrowUpRight : ArrowDownRight
  const color = pct === null || flat ? theme.color.textMuted : toneColors(up ? 'success' : 'error').fg
  return (
    <View style={styles.tile}>
      <Text variant="caption" tone="muted" numberOfLines={1}>
        {label}
      </Text>
      <View style={styles.line}>
        <Icon size={16} color={color} />
        <Text variant="money" style={{ color }}>
          {pct === null ? noReference : `${up ? '+' : flat ? '' : '−'}${formatPct(Math.abs(pct))}`}
        </Text>
      </View>
      {pct !== null && hint ? <Text variant="label">{hint}</Text> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  tile: { flexBasis: '47%', flexGrow: 1, gap: theme.space.xs, padding: theme.space.md, borderRadius: theme.radius.field, backgroundColor: theme.color.page },
  line: { flexDirection: 'row', alignItems: 'center', gap: theme.space.xs }
})
