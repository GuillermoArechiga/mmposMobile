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
import { maySync, type ClaimedMain } from '../domain/mainClaim'
import { askPhoneLock, hasPhoneLock } from '../services/phoneLock'
import { useMainDataStore } from '../store/useMainDataStore'
import { useMainPosStore } from '../store/useMainPosStore'
import { AskAdminPin } from './AskAdminPin'
import { LeaveProblem } from './LeaveProblem'
import { OpenShiftNotice } from './OpenShiftNotice'

const WHAT_HAPPENS = [
  { key: 'sends', icon: CloudUpload },
  { key: 'deletes', icon: Trash2 },
  { key: 'frees', icon: MonitorSmartphone },
  { key: 'signIn', icon: LogIn }
] as const

type Step = { name: 'explain' | 'pin'; discard: boolean }
const FIRST: Step = { name: 'explain', discard: false }

type Flow = { claimed: ClaimedMain; locked?: boolean; /** To the Shift page, for who may open it. */ onCloseShift?: () => void }

/**
 * Logs out, as the desktop does: sends what is waiting, frees the location, deletes this device's data and signs the
 * account out. It says so first, and asks for an administrator's PIN.
 * `locked`: before anyone unlocks it. Whoever forgot the PIN (and maybe the password) still has to be able to leave, so
 * it asks for none, and offers to leave even when nothing can be sent. The phone's own lock, if it has one, is asked for.
 */
export function LogoutSheet({ claimed, locked = false, onCloseShift, visible, onClose }: Flow & { visible: boolean; onClose: () => void }) {
  const { t } = useTranslation('mainPos')
  const phase = useMainDataStore((s) => s.phase)
  const { leave, busy, clearError } = useMainPosStore()
  const signOut = useAuthStore((s) => s.logout)
  const changeMode = useChangeMode()
  // Only this business's own session may send what is waiting here.
  const cannotSend = useAuthStore((s) => locked && s.status !== 'unreachable' && !maySync(claimed, s))
  /** One sheet for both steps: iOS may not open a second one while the first is closing. */
  const [step, setStep] = useState<Step>(FIRST)
  const close = () => {
    setStep(FIRST)
    clearError()
    onClose()
  }

  const logOut = async (options: { discard?: boolean; force?: boolean }) => {
    if (locked && (await hasPhoneLock()) && !(await askPhoneLock({ message: t('phoneLock.logout'), cancelLabel: t('common:cancel') }))) return
    // Back to the explanation: what stops it, if anything does, is said there.
    setStep(FIRST)
    // Freeing the location needs the account: it signs out only once that is done.
    if (!(await leave(options))) return
    onClose()
    await changeMode()
    await signOut()
  }
  // Data that never arrived or cannot be opened has no PINs to check: only then does it log out without one.
  const confirm = (discard: boolean) => (phase === 'ready' && !locked ? setStep({ name: 'pin', discard }) : void logOut({ discard }))

  return (
    <SheetModal visible={visible} title={t(step.name === 'pin' ? 'pins.adminTitle' : 'logout.title')} onClose={close}>
      {step.name === 'explain' ? (
        <>
          <OpenShiftNotice
            claimed={claimed}
            unsent={cannotSend}
            locked={locked}
            onCloseShift={
              onCloseShift
                ? () => {
                    close()
                    onCloseShift()
                  }
                : undefined
            }
          />
          <Text tone="secondary">{t('logout.body')}</Text>
          {WHAT_HAPPENS.filter(({ key }) => !cannotSend || key === 'deletes' || key === 'signIn').map(({ key, icon: Icon }) => (
            <View key={key} style={styles.line}>
              <Icon size={20} color={theme.color.textSecondary} />
              <Text style={styles.text}>{t(`logout.${key}`, { location: claimed.locationName })}</Text>
            </View>
          ))}
          <Text variant="caption" tone="muted">
            {t(cannotSend ? 'logout.forceBody' : locked ? 'logout.needsLocked' : 'logout.needs')}
          </Text>
          <LeaveProblem onDiscard={() => confirm(true)} onForce={locked ? () => void logOut({ force: true }) : undefined} />
          <Button variant="dangerSoft" icon={LogOut} loading={busy} label={t(cannotSend ? 'logout.force' : 'nav:logout')} onPress={() => (cannotSend ? void logOut({ force: true }) : confirm(false))} />
          <Button variant="outline" label={t('common:cancel')} disabled={busy} onPress={close} />
        </>
      ) : null}
      {step.name === 'pin' ? <AskAdminPin onAllowed={() => void logOut({ discard: step.discard })} /> : null}
    </SheetModal>
  )
}

/** The button that opens it, on the pages of this device. */
export function LogoutMain(flow: Flow) {
  const { t } = useTranslation('mainPos')
  const closed = useMainDataStore((s) => s.phase === 'closed')
  const [open, setOpen] = useState(false)
  return (
    <>
      <LogoutSheet {...flow} visible={open} onClose={() => setOpen(false)} />
      <Button variant="dangerSoft" icon={LogOut} label={t(flow.locked ? 'logout.device' : 'nav:logout')} disabled={closed && !flow.locked} onPress={() => setOpen(true)} />
    </>
  )
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'flex-start', gap: theme.space.md },
  text: { flex: 1 }
})
