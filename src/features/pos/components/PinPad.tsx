import { useRef, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { theme } from '@/shared/theme/theme'
import { Text } from '@/shared/ui/Text'
import { Keypad, type KeypadKey } from './Keypad'

export const PIN_LENGTH = 4
/**
 * The staff PIN pad (dots, a line for what went wrong, and the keys), shared by the handheld's lock screen and the
 * kitchen display. It calls `onSubmit` with the PIN once all digits are in, and clears itself when that settles, so a
 * wrong PIN can simply be typed again. `message` is an error (red), `hint` a quiet line when there is no error.
 */
export function PinPad({
  busy,
  message,
  hint,
  onSubmit,
  onClearMessage
}: {
  busy: boolean
  message: string | null
  hint?: string | null
  onSubmit: (pin: string) => void | Promise<void>
  onClearMessage?: () => void
}) {
  const [pin, setDots] = useState('')
  // Two quick taps can come before the pad is drawn again: each one builds on what was typed, not on what is drawn.
  const typed = useRef('')
  const setPin = (value: string) => {
    typed.current = value
    setDots(value)
  }

  function press(key: KeypadKey) {
    if (busy) return
    if (key === 'clear') {
      setPin('')
      onClearMessage?.()
      return
    }
    if (key === 'back') return setPin(typed.current.slice(0, -1))
    // Already sent, and being checked.
    if (typed.current.length === PIN_LENGTH) return
    const next = typed.current + key
    setPin(next)
    if (next.length === PIN_LENGTH) void Promise.resolve(onSubmit(next)).finally(() => setPin(''))
  }

  return (
    <View style={styles.wrap}>
      <View style={styles.dots} accessibilityLabel={`${pin.length} / ${PIN_LENGTH}`}>
        {Array.from({ length: PIN_LENGTH }, (_, i) => (
          <View key={i} style={[styles.dot, i < pin.length ? styles.dotOn : null]} />
        ))}
      </View>

      <Text variant="caption" tone={message ? 'error' : 'muted'} style={[styles.text, styles.message]} accessibilityLiveRegion="polite">
        {message ?? hint ?? ' '}
      </Text>

      <Keypad onPress={press} disabled={busy} />
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { gap: theme.space.lg },
  text: { textAlign: 'center' },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 12 },
  dot: { width: 14, height: 14, borderRadius: 7, borderWidth: 1.5, borderColor: theme.color.textFaint },
  dotOn: { borderColor: theme.color.primary, backgroundColor: theme.color.primary },
  message: { minHeight: 18, marginTop: -theme.space.sm }
})
