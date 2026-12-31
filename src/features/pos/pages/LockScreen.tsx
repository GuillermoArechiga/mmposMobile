import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { Lock } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { toAppError, userMessageKey } from '@/shared/api/errors'
import { useStaffSession } from '@/shared/lan/staffSession'
import { theme } from '@/shared/theme/theme'
import { APP_BAR_HEIGHT, AppBar } from '@/shared/ui/AppBar'
import { Text } from '@/shared/ui/Text'
import { IconTile } from '@/shared/ui/IconTile'
import { PinPad } from '../components/PinPad'
import { posService } from '../services/posService'
import { DefaultPinPage } from './DefaultPinPage'

/**
 * The handheld's lock screen (the desktop's LockScreen, same look): staff type their 4-digit PIN on the same pad; the
 * main checks it and opens a session for them, or has them replace the PIN everyone starts with. Locks again on start, on the lock button, after inactivity, or when the main ends the session.
 */
export function LockScreen({
  title,
  subtitle,
  bar = <AppBar />,
  footer,
  roleMessage
}: {
  title: string
  subtitle?: string | null
  /** The bar of a linked phone, with its ways out; a main POS has only the app's. */
  bar?: React.ReactNode
  footer?: React.ReactNode
  roleMessage?: string
}) {
  const { t } = useTranslation('pos')
  const insets = useSafeAreaInsets()
  const lockedBy = useStaffSession((s) => s.lockedBy)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [replacingPin, setReplacingPin] = useState(false)

  async function submit(code: string) {
    setBusy(true)
    setMessage(null)
    try {
      await posService.unlock(code)
    } catch (err) {
      const error = toAppError(err)
      if (error.code === 'STAFF_PIN_DEFAULT') return setReplacingPin(true)
      setMessage(error.code === 'STAFF_ROLE' && roleMessage ? roleMessage : t(userMessageKey(error)))
    } finally {
      setBusy(false)
    }
  }

  if (replacingPin) return <DefaultPinPage onBack={() => setReplacingPin(false)} />

  const reason = lockedBy === 'idle' ? t('lock.idle') : lockedBy === 'main' ? t('lock.main') : null

  return (
    <SafeAreaView style={styles.safe} edges={['left', 'right', 'bottom']}>
      {bar}
      <View style={styles.center}>
        <View style={styles.card}>
          <View style={styles.header}>
            <IconTile icon={Lock} tone="primary" size={48} />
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

          <PinPad busy={busy} message={message} hint={reason} onSubmit={submit} onClearMessage={() => setMessage(null)} />
        </View>
      </View>

      {/* As much under the pad as the bar takes above it, so the pad is in the middle of the screen, not of what is left. */}
      {footer ? <View style={styles.footer}>{footer}</View> : <View style={[styles.balance, { height: Math.max(0, insets.top + APP_BAR_HEIGHT - insets.bottom) }]} />}
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.color.page },
  // On a small screen the pad keeps its size and the balance gives way.
  center: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: theme.gutter, paddingVertical: theme.space.sm },
  balance: { flexShrink: 1 },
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
  text: { textAlign: 'center' },
  footer: { paddingHorizontal: theme.gutter, paddingBottom: theme.space.md, alignItems: 'center' }
})
