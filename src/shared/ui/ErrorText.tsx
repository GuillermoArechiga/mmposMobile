import type { StyleProp, TextStyle } from 'react-native'
import { useErrorText } from '../hooks/useErrorText'
import { Text } from './Text'

/** A line of red words under what failed: an error or a sentence of our own; nothing when there is none. */
export function ErrorText({ error, style }: { error: unknown; style?: StyleProp<TextStyle> }) {
  const words = useErrorText()(error)
  if (!words) return null
  return (
    <Text variant="caption" tone="error" accessibilityLiveRegion="polite" style={style}>
      {words}
    </Text>
  )
}
