import { StyleSheet, View } from 'react-native'
import { Chip } from './Chip'
import { Text } from './Text'
import { theme } from '../theme/theme'

/** Page controls: a caption on top and numbered page chips (gaps shown as "…"). */
export function Pager({ caption, window, current, onSelect, disabled }: { caption: string; window: (number | null)[]; current: number; onSelect: (page: number) => void; disabled?: boolean }) {
  if (window.length <= 1) return null
  return (
    <View style={styles.wrap}>
      <Text variant="caption" tone="muted">
        {caption}
      </Text>
      <View style={styles.row}>
        {window.map((page, i) =>
          page === null ? (
            <Text key={`gap${i}`} tone="subtle">
              …
            </Text>
          ) : (
            <Chip key={page} label={String(page)} selected={page === current} onPress={() => !disabled && onSelect(page)} />
          )
        )}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { gap: theme.space.sm, alignItems: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm, flexWrap: 'wrap', justifyContent: 'center' }
})
