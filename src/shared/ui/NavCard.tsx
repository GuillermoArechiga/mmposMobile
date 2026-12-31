import type { ReactNode } from 'react'
import { StyleSheet, View, type ViewStyle } from 'react-native'
import { ChevronRight, type LucideIcon } from 'lucide-react-native'
import { theme } from '../theme/theme'
import { Card } from './Card'
import { IconTile } from './IconTile'
import { Text } from './Text'

type Props = {
  icon: LucideIcon
  color?: string
  title: string
  description?: string | null
  badge?: ReactNode
  accessibilityLabel?: string
  onPress: () => void
  style?: ViewStyle
}

/** A place to go, or what this screen will be: icon, name, a sentence about it. */
export function NavCard({ icon, color = theme.color.primary, title, description, badge, accessibilityLabel, onPress, style }: Props) {
  return (
    <Card onPress={onPress} accessibilityLabel={accessibilityLabel ?? title} style={style}>
      <View style={styles.row}>
        <IconTile icon={icon} color={color} size={44} />
        <View style={styles.text}>
          <View style={styles.title}>
            <Text weight="semibold" style={styles.name}>
              {title}
            </Text>
            {badge}
          </View>
          {description ? (
            <Text variant="caption" tone="muted">
              {description}
            </Text>
          ) : null}
        </View>
        <ChevronRight size={18} color={theme.color.textFaint} />
      </View>
    </Card>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.space.lg },
  text: { flex: 1, minWidth: 0, gap: theme.space.xs },
  title: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm },
  name: { flex: 1 }
})
