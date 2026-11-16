import { StyleSheet, View } from 'react-native'
import { theme } from '../theme/theme'
import { Text } from './Text'

/** A quiet "nothing here" line inside a card. */
export function EmptyNote({ children }: { children: string }) {
  return (
    <View style={styles.box}>
      <Text variant="caption" tone="muted" style={styles.text}>
        {children}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  box: { padding: theme.space.lg, borderRadius: theme.radius.field, backgroundColor: theme.color.page },
  text: { textAlign: 'center' }
})
