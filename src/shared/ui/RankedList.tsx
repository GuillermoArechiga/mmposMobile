import { StyleSheet, View } from 'react-native'
import { withOpacity } from '../theme/color'
import { theme } from '../theme/theme'
import { ProgressBar } from './ProgressBar'
import { Text } from './Text'

export type RankedItem = {
  key: string
  name: string
  /** Right-aligned figure (already formatted). */
  value: string
  /** Bar length, 0–100 (relative to the leader). */
  share: number
  meta?: string | null
}

const PODIUM = [theme.color.warning, theme.color.textSecondary, theme.color.hue.orange]

/**
 * A ranked list with a share bar per row (top products, categories, staff, tables, locations). `podium`: the desktop's
 * best sellers, with a medal for the first three and the detail on its own line.
 */
export function RankedList({ items, podium = false }: { items: RankedItem[]; podium?: boolean }) {
  return (
    <View style={styles.list}>
      {items.map((item, index) => (
        <View key={item.key} style={styles.row}>
          {podium ? (
            <View style={[styles.medal, { backgroundColor: withOpacity(PODIUM[index] ?? theme.color.text, index < PODIUM.length ? 0.15 : 0.05) }]}>
              <Text variant="label" weight="bold" style={{ color: PODIUM[index] ?? theme.color.textMuted }}>
                {index + 1}
              </Text>
            </View>
          ) : (
            <Text variant="label" style={styles.rank}>
              {index + 1}
            </Text>
          )}
          <View style={styles.main}>
            <View style={styles.line}>
              <Text weight="medium" numberOfLines={1} style={styles.name}>
                {item.name}
              </Text>
              <Text variant="money" style={styles.value}>
                {item.value}
              </Text>
            </View>
            <View style={styles.line}>
              <ProgressBar value={item.share} minWidth={3} />
              {item.meta && !podium ? (
                <Text variant="label" numberOfLines={1}>
                  {item.meta}
                </Text>
              ) : null}
            </View>
            {item.meta && podium ? (
              <Text variant="label" numberOfLines={1}>
                {item.meta}
              </Text>
            ) : null}
          </View>
        </View>
      ))}
    </View>
  )
}

/** Share of the leader for a ranked column: the biggest gets 100. */
export const shareOfMax = (value: number, max: number): number => (max > 0 ? (value / max) * 100 : 0)

const styles = StyleSheet.create({
  list: { gap: theme.space.lg },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: theme.space.md },
  rank: { width: 18, textAlign: 'center', paddingTop: 2 },
  medal: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  main: { flex: 1, gap: theme.space.xs },
  line: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md },
  name: { flex: 1 },
  value: { fontSize: theme.fontSize.base }
})
