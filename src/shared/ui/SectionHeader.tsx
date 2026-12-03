import { StyleSheet, View } from 'react-native'
import { theme } from '../theme/theme'
import { Text } from './Text'

export function SectionHeader({ title, right }: { title: string; right?: string | null }) {
  return (
    <View style={styles.row}>
      <Text variant="heading">{title}</Text>
      {right ? (
        <Text variant="caption" tone="muted">
          {right}
        </Text>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: theme.space.md }
})
