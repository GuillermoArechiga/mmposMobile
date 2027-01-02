import { StyleSheet, View } from 'react-native'
import { CircleAlert } from 'lucide-react-native'
import { theme } from '../theme/theme'
import { Text } from './Text'

/** What is wrong with a field that is not a text one (a picture...), under it. */
export function FieldProblem({ children }: { children: string }) {
  return (
    <View style={styles.problem} accessibilityRole="alert">
      <CircleAlert size={14} color={theme.color.error} />
      <Text variant="caption" tone="error" style={styles.words}>
        {children}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  problem: { flexDirection: 'row', alignItems: 'center', gap: theme.space.xs },
  words: { flex: 1 }
})
