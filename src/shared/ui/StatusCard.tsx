import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { withOpacity } from '../theme/color'
import { theme } from '../theme/theme'
import { useInSheet } from './SheetModal'
import { Text } from './Text'
import { toneColors, type Tone } from './tone'

type Props = {
  left: ReactNode
  title: string
  /** Its state in words; `tone` adds a dot of that colour before it. */
  status: string
  tone?: Tone
  right?: ReactNode
}

/** What this device has and how it is now: the account, the main device it is linked to. */
export function StatusCard({ left, title, status, tone, right }: Props) {
  const inSheet = useInSheet()
  return (
    <View style={[styles.card, inSheet ? styles.inSheet : null]}>
      {left}
      <View style={styles.text}>
        <Text weight="semibold" numberOfLines={1}>
          {title}
        </Text>
        <View style={styles.status}>
          {tone ? <View style={[styles.dot, { backgroundColor: toneColors(tone).fg }]} /> : null}
          <Text variant="caption" tone="muted" numberOfLines={2} style={[styles.shrink, tone === 'warning' ? styles.warning : null]} accessibilityLiveRegion="polite">
            {status}
          </Text>
        </View>
      </View>
      {right}
    </View>
  )
}

const styles = StyleSheet.create({
  card: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: theme.space.md, padding: theme.space.md, borderRadius: theme.radius.hero, borderWidth: theme.borderWidth, borderColor: withOpacity(theme.color.text, 0.06), backgroundColor: theme.color.surface },
  // A sheet already has the colour of a card.
  inSheet: { backgroundColor: theme.color.page },
  text: { flex: 1, minWidth: 0, gap: 2 },
  status: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm },
  dot: { width: 8, height: 8, borderRadius: 4 },
  shrink: { flexShrink: 1 },
  warning: { color: theme.color.warning }
})
