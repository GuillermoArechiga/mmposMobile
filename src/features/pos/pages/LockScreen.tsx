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
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'] as const

/**
 * The handheld's lock screen (the desktop's LockScreen): staff type their 4-digit PIN; the main checks it and opens a
 * session for them. Locks again on start, on the lock button, after inactivity, or when the main ends the session.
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
    if (busy || !key) return
    if (key === 'del') return setPin((p) => p.slice(0, -1))
    const next = (pin + key).slice(0, PIN_LENGTH)
    setPin(next)
    if (next.length === PIN_LENGTH) void submit(next)
  }

  const reason = lockedBy === 'idle' ? t('lock.idle') : lockedBy === 'main' ? t('lock.main') : null

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.top}>
        <View style={styles.badge}>
          <Lock size={22} color={theme.color.primary} />
        </View>
        <Text variant="title" style={styles.center} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text tone="muted" style={styles.center} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>

      <View style={styles.middle}>
        <Text variant="heading" style={styles.center}>
          {busy ? t('lock.checking') : t('lock.title')}
        </Text>
        <View style={styles.dots} accessibilityLabel={`${pin.length} / ${PIN_LENGTH}`}>
          {Array.from({ length: PIN_LENGTH }, (_, i) => (
            <View key={i} style={[styles.dot, i < pin.length ? styles.dotOn : null]} />
          ))}
        </View>
        <Text variant="caption" tone={message ? 'error' : 'muted'} style={[styles.center, styles.message]} accessibilityLiveRegion="polite">
          {message ?? reason ?? ' '}
        </Text>
      </View>

      <View style={styles.pad}>
        {KEYS.map((key, i) =>
          key ? (
            <Pressable
              key={i}
              onPress={() => press(key)}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel={key === 'del' ? t('lock.deleteDigit') : key}
              style={({ pressed }) => [styles.key, pressed ? styles.keyPressed : null]}
            >
              {key === 'del' ? <Delete size={24} color={theme.color.text} /> : <Text variant="title">{key}</Text>}
            </Pressable>
          ) : (
            <View key={i} style={styles.keyEmpty} />
          )
        )}
      </View>

      {footer ? <View style={styles.footer}>{footer}</View> : null}
    </SafeAreaView>
  )
}

const KEY = 76

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: theme.color.page,
    paddingHorizontal: theme.gutter,
    justifyContent: 'space-between'
  },
  top: {
    alignItems: 'center',
    gap: theme.space.sm,
    paddingTop: theme.space.xl
  },
  badge: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.color.primaryTint
  },
  center: { textAlign: 'center' },
  middle: { alignItems: 'center', gap: theme.space.lg },
  dots: { flexDirection: 'row', gap: theme.space.lg },
  dot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: theme.color.textMuted
  },
  dotOn: {
    backgroundColor: theme.color.primary,
    borderColor: theme.color.primary
  },
  message: { minHeight: 18 },
  pad: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: theme.space.lg,
    maxWidth: KEY * 3 + theme.space.lg * 2 + 4,
    alignSelf: 'center'
  },
  key: {
    width: KEY,
    height: KEY,
    borderRadius: KEY / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.color.surface,
    borderWidth: theme.borderWidth,
    borderColor: theme.color.border
  },
  keyPressed: {
    backgroundColor: theme.color.primaryTint,
    borderColor: theme.color.primary
  },
  keyEmpty: { width: KEY, height: KEY },
  footer: { paddingBottom: theme.space.md, alignItems: 'center' }
})
