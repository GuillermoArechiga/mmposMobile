import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import type { LucideIcon } from 'lucide-react-native'
import { theme } from '../theme/theme'
import { Text } from './Text'
import { toneColors, type Tone } from './tone'

type Props = {
  icon: LucideIcon
  /** Icon colour (decorative: the label always says what it is). */
  iconColor?: string
  label: string
  value: string
  hint?: string | null
  /** Colours the value (errors/warnings); neutral by default. */
  tone?: Tone
  /** Change vs the previous period, under the value (a phone tile is too narrow to share the label's line). */
  trend?: ReactNode
}

/** One compact figure: icon + label, big tabular value, small hint (the web's KPI tile). */
export function KpiTile({ icon: Icon, iconColor = theme.color.textMuted, label, value, hint, tone = 'neutral', trend }: Props) {
  return (
    <View style={styles.tile}>
      <View style={styles.label}>
        <Icon size={13} color={iconColor} />
        <Text variant="caption" tone="muted" numberOfLines={1} style={styles.labelText}>
          {label}
        </Text>
      </View>
      <Text variant="money" numberOfLines={1} adjustsFontSizeToFit style={tone === 'neutral' ? undefined : { color: toneColors(tone).fg }}>
        {value}
      </Text>
      {trend}
      {hint ? (
        <Text variant="label" numberOfLines={1}>
          {hint}
        </Text>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  tile: {
    flexBasis: '47%',
    flexGrow: 1,
    gap: theme.space.xs,
    padding: theme.space.lg,
    borderRadius: theme.radius.card,
    borderWidth: theme.borderWidth,
    borderColor: theme.color.border,
    backgroundColor: theme.color.surface
  },
  label: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm },
  labelText: { flexShrink: 1, flexGrow: 1 }
})
