import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react-native'
import { StyleSheet, View } from 'react-native'
import { theme } from '../theme/theme'
import { Card } from './Card'
import { Text } from './Text'

type Props = { title?: string; subtitle?: string | null; action?: ReactNode; icon?: LucideIcon; children: ReactNode }

/**
 * The frame of every block on a report page (the web's TodayCard): bold title, muted subtitle, an optional
 * action on the right, then the content. One component so spacing and type stay identical everywhere.
 */
export function SectionCard({ title, subtitle, action, icon: Icon, children }: Props) {
  return (
    <Card style={styles.card}>
      <View style={styles.body}>
        {title || action ? (
          <View style={styles.header}>
            <View style={styles.titles}>
              {title ? (
                <View style={styles.titleLine}>
                  {Icon ? <Icon size={15} color={theme.color.textMuted} /> : null}
                  <Text variant="heading" numberOfLines={2} style={styles.titleText}>
                    {title}
                  </Text>
                </View>
              ) : null}
              {subtitle ? (
                <Text variant="caption" tone="muted">
                  {subtitle}
                </Text>
              ) : null}
            </View>
            {action}
          </View>
        ) : null}
        {children}
      </View>
    </Card>
  )
}

const styles = StyleSheet.create({
  // Report blocks use the web's larger rounding (rounded-2xl).
  card: { borderRadius: theme.radius.hero },
  body: { gap: theme.space.lg },
  header: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: theme.space.md },
  titles: { flex: 1, gap: theme.space.xs },
  titleLine: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm },
  titleText: { flexShrink: 1 }
})
