import { Pressable, StyleSheet } from 'react-native'
import { theme } from '../theme/theme'
import { Text } from './Text'

export function Chip({ label, note, alert, selected, onPress }: { label: string; /** A count after the label; `alert` colours it. */ note?: string; alert?: boolean; selected?: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: Boolean(selected) }}
      style={[
        styles.chip,
        selected ? { backgroundColor: theme.color.primaryTint, borderColor: theme.color.primary } : null
      ]}
    >
      <Text variant="caption" weight="medium" tone={selected ? 'primary' : 'secondary'}>
        {label}
        {note ? (
          <Text variant="caption" weight="bold" tone={alert ? 'error' : 'subtle'}>
            {`  ${note}`}
          </Text>
        ) : null}
      </Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  chip: {
    minHeight: theme.touch.minTarget - 8,
    paddingHorizontal: theme.space.lg,
    borderRadius: theme.radius.pill,
    borderWidth: theme.borderWidth,
    borderColor: theme.color.neutral,
    alignItems: 'center',
    justifyContent: 'center'
  }
})
