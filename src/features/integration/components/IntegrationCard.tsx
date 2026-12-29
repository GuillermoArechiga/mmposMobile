import { StyleSheet, Switch, View } from 'react-native'
import type { LucideIcon } from 'lucide-react-native'
import { Badge } from '@/shared/ui/Badge'
import { Card } from '@/shared/ui/Card'
import { cardBody } from '@/shared/ui/splitAccess'
import { Text } from '@/shared/ui/Text'
import { theme } from '@/shared/theme/theme'
import { withOpacity } from '@/shared/theme/color'

type Props = {
  icon: LucideIcon
  iconColor: string
  name: string
  description: string
  statusLabel: string
  /** Green badge when configured/active. */
  positive: boolean
  onPress: () => void
  /** Single-account integrations get an inline switch; list-based ones leave this out. */
  toggle?: { value: boolean; onChange: (next: boolean) => void }
}

/** One integration: icon, name, description and its state in words; tap to configure. */
export function IntegrationCard({ icon: Icon, iconColor, name, description, statusLabel, positive, onPress, toggle }: Props) {
  return (
    <Card onPress={onPress} hasButtons>
      <View style={styles.row}>
        <View style={[styles.icon, { backgroundColor: withOpacity(iconColor, 0.15) }]}>
          <Icon size={22} color={iconColor} />
        </View>
        <View style={styles.flex} {...cardBody(onPress, `${name}, ${statusLabel}, ${description}`)}>
          <Text variant="heading">{name}</Text>
          <Text variant="caption" tone="muted">
            {description}
          </Text>
        </View>
        {toggle ? <Switch value={toggle.value} onValueChange={toggle.onChange} accessibilityLabel={name} trackColor={{ false: theme.color.neutral, true: theme.color.primary }} thumbColor={theme.color.on.primary} /> : null}
      </View>
      <View style={styles.badge}>
        <Badge label={statusLabel} tone={positive ? 'success' : 'neutral'} />
      </View>
    </Card>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md },
  icon: { padding: theme.space.md, borderRadius: theme.radius.box },
  flex: { flex: 1, gap: theme.space.xs },
  badge: { marginTop: theme.space.md }
})
