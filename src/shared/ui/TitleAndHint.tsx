import { StyleSheet, View } from 'react-native'
import { theme } from '../theme/theme'
import { Text } from './Text'

type Props = { title: string; /** What it does or what is chosen now, in smaller words. */ hint?: string | null; danger?: boolean; strong?: boolean }

/** The words of a row: its title and a line about it. They take the room the rest of the row leaves. */
export function TitleAndHint({ title, hint, danger = false, strong = false }: Props) {
  return (
    <View style={styles.words}>
      <Text weight={strong ? 'semibold' : 'medium'} tone={danger ? 'error' : 'default'}>
        {title}
      </Text>
      {hint ? (
        <Text variant="caption" tone="muted">
          {hint}
        </Text>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  words: { flex: 1, minWidth: 0, gap: theme.space.xs }
})
