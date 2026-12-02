import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Delete, Lock } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { toAppError, userMessageKey } from '@/shared/api/errors'
import { useStaffSession } from '@/shared/lan/staffSession'
import { theme } from '@/shared/theme/theme'
import { Text } from '@/shared/ui/Text'
import { posService } from '../services/posService'

const PIN_LENGTH = 4
// Same pad as the desktop's lock screen: 1–9, then clear (red), 0 and delete (amber).
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'back'] as const

/**
 * The handheld's lock screen (the desktop's LockScreen, same look): staff type their 4-digit PIN on the same pad; the
 * main checks it and opens a session for them. Locks again on start, on the lock button, after inactivity, or when the main ends the session.
 */
export function LockScreen({ title, subtitle, footer }: { title: string; subtitle?: string | null; footer?: React.ReactNode }) {
  const { t } = useTranslation('pos')
  const lockedBy = useStaffSession((s) => s.lockedBy)
  const [pin, setPin] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  async function submit(code: string) {
    setBusy(true)
    setMessage(null)
    try {
      await posService.unlock(code)
    } catch (err) {
      setMessage(t(userMessageKey(toAppError(err))))
      setPin('')
    } finally {
      setBusy(false)
    }
  }

  function press(key: (typeof KEYS)[number]) {
    if (busy) return
    if (key === 'clear') {
      setPin('')
      setMessage(null)
      return
    }
    if (key === 'back') return setPin((p) => p.slice(0, -1))
    const next = (pin + key).slice(0, PIN_LENGTH)
    setPin(next)
    if (next.length === PIN_LENGTH) void submit(next)
  }

  const reason = lockedBy === 'idle' ? t('lock.idle') : lockedBy === 'main' ? t('lock.main') : null

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.center}>
        <View style={styles.card}>
          <View style={styles.header}>
            <View style={styles.badge}>
              <Lock size={22} color={theme.color.primary} />
            </View>
            <Text variant="title" style={styles.text} numberOfLines={1}>
              {title}
            </Text>
            {subtitle ? (
              <Text tone="muted" style={styles.text} numberOfLines={1}>
                {subtitle}
              </Text>
            ) : null}
            <Text tone="muted" variant="caption" style={styles.text}>
              {busy ? t('lock.checking') : t('lock.title')}
            </Text>
          </View>

          <View style={styles.dots} accessibilityLabel={`${pin.length} / ${PIN_LENGTH}`}>
            {Array.from({ length: PIN_LENGTH }, (_, i) => (
              <View key={i} style={[styles.dot, i < pin.length ? styles.dotOn : null]} />
            ))}
          </View>

          <Text variant="caption" tone={message ? 'error' : 'muted'} style={[styles.text, styles.message]} accessibilityLiveRegion="polite">
            {message ?? reason ?? ' '}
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
      </View>

      {footer ? <View style={styles.footer}>{footer}</View> : null}
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.color.page, paddingHorizontal: theme.gutter },
  center: { flex: 1, justifyContent: 'center' },
  card: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    gap: theme.space.lg,
    padding: theme.space.xl,
    borderRadius: theme.radius.hero,
    backgroundColor: theme.color.surface,
    borderWidth: theme.borderWidth,
    borderColor: theme.color.border
  },
  header: { alignItems: 'center', gap: theme.space.xs },
  badge: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.color.primaryTint, marginBottom: theme.space.xs },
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
  onError: { color: theme.color.on.error, fontSize: 26, lineHeight: 32 },
  footer: { paddingBottom: theme.space.md, alignItems: 'center' }
})
