import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg'
import type { LucideIcon } from 'lucide-react-native'
import { withOpacity } from '../theme/color'
import { theme } from '../theme/theme'
import { Text } from './Text'

export type Hue = keyof typeof theme.color.hue | 'primary'
export const hueColor = (hue: Hue): string => (hue === 'primary' ? theme.color.primary : theme.color.hue[hue])

/**
 * The one page header every admin page uses (port of the web's PageHeader): tinted icon tile, title, subtitle,
 * actions on the right (wrapping under on narrow phones), and the soft gradient rule underneath.
 */
export function PageHeader({ icon: Icon, hue = 'primary', title, subtitle, actions }: { icon: LucideIcon; hue?: Hue; title: string; subtitle?: string | null; actions?: ReactNode }) {
  const color = hueColor(hue)
  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <View style={styles.titleRow}>
          <View style={[styles.tile, { backgroundColor: withOpacity(color, 0.1) }]}>
            <Icon size={17} color={color} />
          </View>
          <View style={styles.titles}>
            <Text variant="heading" weight="bold" numberOfLines={1}>
              {title}
            </Text>
            {subtitle ? (
              <Text variant="caption" style={styles.subtitle} numberOfLines={2}>
                {subtitle}
              </Text>
            ) : null}
          </View>
        </View>
        {actions ? <View style={styles.actions}>{actions}</View> : null}
      </View>
      <Svg height={2} width="100%">
        <Defs>
          <LinearGradient id="rule" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor={theme.color.secondary} stopOpacity={0} />
            <Stop offset="0.5" stopColor={theme.color.secondary} stopOpacity={0.4} />
            <Stop offset="1" stopColor={theme.color.secondary} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height={2} fill="url(#rule)" />
      </Svg>
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { gap: theme.space.lg },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: theme.space.md },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md, flexShrink: 1, minWidth: 180 },
  tile: { width: 36, height: 36, borderRadius: theme.radius.box, alignItems: 'center', justifyContent: 'center' },
  titles: { flexShrink: 1 },
  subtitle: { color: withOpacity(theme.color.text, 0.4) },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: theme.space.sm }
})
