import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { Delete } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { theme } from '@/shared/theme/theme'
import { Text } from '@/shared/ui/Text'

export const PIN_LENGTH = 4
// Same pad as the desktop's lock screen: 1–9, then clear (red), 0 and delete (amber).
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'back'] as const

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
  const { t } = useTranslation('pos')
  const [pin, setPin] = useState('')

  function press(key: (typeof KEYS)[number]) {
    if (busy) return
    if (key === 'clear') {
      setPin('')
      onClearMessage?.()
      return
    }
    if (key === 'back') return setPin((p) => p.slice(0, -1))
    const next = (pin + key).slice(0, PIN_LENGTH)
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

      <View style={styles.pad}>
        {KEYS.map((key) => (
          <Pressable
            key={key}
            onPress={() => press(key)}
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel={key === 'back' ? t('lock.deleteDigit') : key === 'clear' ? t('lock.clear') : key}
            style={({ pressed }) => [
              styles.key,
              key === 'clear' ? styles.keyClear : key === 'back' ? styles.keyBack : styles.keyDigit,
              pressed ? styles.keyPressed : null,
              busy ? styles.keyBusy : null
            ]}
          >
            {key === 'back' ? (
              <Delete size={26} color={theme.color.on.warning} />
            ) : key === 'clear' ? (
              <Text variant="title" style={styles.onError}>
                C
              </Text>
            ) : (
              <Text variant="title" style={styles.digit}>
                {key}
              </Text>
            )}
          </Pressable>
        ))}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { gap: theme.space.lg },
  text: { textAlign: 'center' },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 12 },
  dot: { width: 14, height: 14, borderRadius: 7, backgroundColor: theme.color.chrome },
  dotOn: { backgroundColor: theme.color.primary },
  message: { minHeight: 18, marginTop: -theme.space.sm },
  pad: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: theme.space.md },
  key: { width: '31%', height: 68, borderRadius: theme.radius.selector, alignItems: 'center', justifyContent: 'center' },
  keyDigit: { borderWidth: 1.5, borderColor: theme.color.primary, backgroundColor: 'transparent' },
  keyClear: { backgroundColor: theme.color.error },
  keyBack: { backgroundColor: theme.color.warning },
  keyPressed: { opacity: 0.85, transform: [{ scale: 0.95 }] },
  keyBusy: { opacity: theme.opacity.disabled },
  digit: { color: theme.color.primary, fontSize: 28, lineHeight: 34 },
  onError: { color: theme.color.on.error, fontSize: 26, lineHeight: 32 }
})
