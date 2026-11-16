import { StyleSheet, View } from 'react-native'
import { WifiOff } from 'lucide-react-native'
import { theme } from '../theme/theme'
import { Text } from './Text'

/** "Can't reach the main device — showing data from 10:42." Shown above cached content. */
export function OfflineBanner({ message }: { message: string }) {
  return (
    <View style={styles.row} accessibilityRole="alert">
      <WifiOff size={16} color={theme.color.warning} />
      <Text variant="caption" style={styles.text}>
        {message}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space.md,
    padding: theme.space.md,
    borderRadius: theme.radius.field,
    backgroundColor: theme.color.warningTint
  },
  text: { flex: 1 }
})
