import { Pressable } from 'react-native'
import { Text } from './Text'

/** An inline action in the primary colour ("View all", "Details"). */
export function TextLink({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="link" hitSlop={8}>
      <Text variant="caption" weight="semibold" tone="primary">
        {label}
      </Text>
    </Pressable>
  )
}
