import { StyleSheet, View } from 'react-native'
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg'
import type { LucideIcon } from 'lucide-react-native'
import { withOpacity } from '../theme/color'
import { theme } from '../theme/theme'
import { Button } from './Button'
import { Text } from './Text'

export type Hue = keyof typeof theme.color.hue | 'primary'
export const hueColor = (hue: Hue): string => (hue === 'primary' ? theme.color.primary : theme.color.hue[hue])

/** A page-level action. At most one `primary` (the page's main task); the rest are outlined. */
export type HeaderAction = { label: string; icon?: LucideIcon; onPress: () => void; primary?: boolean }

/**
 * The one page header every admin page uses (port of the web's PageHeader): tinted icon tile, title, subtitle, then
 * the page's actions as one full-width row of equal 44px buttons (a phone has no room for them beside the title, and
 * a row of equals lines up with the content below), and the soft gradient rule underneath.
 */
export function PageHeader({ icon: Icon, hue = 'primary', title, subtitle, actions }: { icon: LucideIcon; hue?: Hue; title: string; subtitle?: string | null; actions?: readonly HeaderAction[] }) {
  const color = hueColor(hue)
  return (
    <View style={styles.wrap}>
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
      {actions?.length ? (
        <View style={styles.actions}>
          {actions.map((a) => (
            <View key={a.label} style={styles.action}>
              <Button variant={a.primary ? 'primary' : 'outline'} icon={a.icon} label={a.label} onPress={a.onPress} />
            </View>
          ))}
        </View>
      ) : null}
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
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md },
  tile: { width: 36, height: 36, borderRadius: theme.radius.box, alignItems: 'center', justifyContent: 'center' },
  titles: { flexShrink: 1 },
  subtitle: { color: withOpacity(theme.color.text, 0.4) },
  actions: { flexDirection: 'row', gap: theme.space.md },
  action: { flex: 1 }
})
