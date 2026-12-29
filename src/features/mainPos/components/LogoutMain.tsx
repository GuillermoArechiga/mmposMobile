import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { CloudUpload, LogIn, LogOut, MonitorSmartphone, Trash2 } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { theme } from '@/shared/theme/theme'
import { Button } from '@/shared/ui/Button'
import { SheetModal } from '@/shared/ui/SheetModal'
import { Text } from '@/shared/ui/Text'
import { useAuthStore } from '@/features/auth/store/useAuthStore'
import { useChangeMode } from '@/features/setup/hooks/useChangeMode'
import type { ClaimedMain } from '../domain/mainClaim'
import { useMainDataStore } from '../store/useMainDataStore'
import { useMainPosStore } from '../store/useMainPosStore'
import { AskAdminPin } from './AskAdminPin'
import { LeaveProblem } from './LeaveProblem'

const WHAT_HAPPENS = [
  { key: 'sends', icon: CloudUpload },
  { key: 'deletes', icon: Trash2 },
  { key: 'frees', icon: MonitorSmartphone },
  { key: 'signIn', icon: LogIn }
] as const

type Step = { name: 'explain' | 'pin'; discard: boolean }

/**
 * Logs out, as the desktop does: sends what is waiting, frees the location, deletes this device's data and signs the
 * account out. It says so first, and asks for an administrator's PIN.
 */
export function LogoutMain({ claimed }: { claimed: ClaimedMain }) {
  const { t } = useTranslation('mainPos')
  const phase = useMainDataStore((s) => s.phase)
  const { leave, busy } = useMainPosStore()
  const signOut = useAuthStore((s) => s.logout)
  const changeMode = useChangeMode()
  /** One sheet for both steps: iOS may not open a second one while the first is closing. */
  const [step, setStep] = useState<Step | null>(null)

  const logOut = async (discard: boolean) => {
    setStep(null)
    // Freeing the location needs the account: it signs out only once that is done.
    if (!(await leave({ discard }))) return
    await changeMode()
    await signOut()
  }
  // Data that never arrived or cannot be opened has no PINs to check: only then does it log out without one.
  const confirm = (discard: boolean) => (phase === 'ready' ? setStep({ name: 'pin', discard }) : void logOut(discard))

  return (
    <>
      <SheetModal visible={step !== null} title={t(step?.name === 'pin' ? 'pins.adminTitle' : 'logout.title')} onClose={() => setStep(null)}>
        {step?.name === 'explain' ? (
          <>
            <Text tone="secondary">{t('logout.body')}</Text>
            {WHAT_HAPPENS.map(({ key, icon: Icon }) => (
              <View key={key} style={styles.line}>
                <Icon size={20} color={theme.color.textSecondary} />
                <Text style={styles.text}>{t(`logout.${key}`, { location: claimed.locationName })}</Text>
              </View>
            ))}
            <Text variant="caption" tone="muted">
              {t('logout.needs')}
            </Text>
            <Button variant="dangerSoft" icon={LogOut} label={t('nav:logout')} onPress={() => confirm(false)} />
            <Button variant="outline" label={t('common:cancel')} onPress={() => setStep(null)} />
          </>
        ) : null}
        {step?.name === 'pin' ? <AskAdminPin onAllowed={() => void logOut(step.discard)} /> : null}
      </SheetModal>
      <LeaveProblem onDiscard={() => confirm(true)} />
      <Button
        variant="dangerSoft"
        icon={LogOut}
        label={t('nav:logout')}
        loading={busy}
        disabled={phase === 'closed'}
        onPress={() => setStep({ name: 'explain', discard: false })}
      />
    </>
  )
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'flex-start', gap: theme.space.md },
  text: { flex: 1 }
})
