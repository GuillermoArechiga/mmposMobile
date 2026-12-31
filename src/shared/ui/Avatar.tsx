import { StyleSheet, View } from 'react-native'
import { withOpacity } from '../theme/color'
import { theme } from '../theme/theme'
import { Text } from './Text'

/** Someone's (or a business's) initials. A person's is round; `solid` is for the page that is about them. */
export function Avatar({ initials, color = theme.color.primary, size = 40, round = true, solid = false }: { initials: string; color?: string; size?: number; round?: boolean; solid?: boolean }) {
  return (
    <View style={[styles.avatar, { width: size, height: size, borderRadius: round ? size / 2 : theme.radius.box, backgroundColor: solid ? color : withOpacity(color, 0.15) }]}>
      <Text variant={size >= 52 ? 'title' : size < 40 ? 'caption' : 'body'} weight={size >= 52 ? undefined : 'bold'} style={{ color: solid ? theme.color.on.primary : color }}>
        {initials}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  avatar: { alignItems: 'center', justifyContent: 'center' }
})
