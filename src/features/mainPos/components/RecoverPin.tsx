import { useEffect, useState } from 'react'
import { LogIn, ScanFace } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { Alert } from '@/shared/ui/Alert'
import { Button } from '@/shared/ui/Button'
import { SheetModal } from '@/shared/ui/SheetModal'
import { LinesSkeleton } from '@/shared/ui/Skeleton'
import { useAuthStore } from '@/features/auth/store/useAuthStore'
import { NewPin } from '@/features/pos/components/NewPin'
import { posService } from '@/features/pos/services/posService'
import { pinRecoveryFor } from '../domain/pinRecovery'
import type { ClaimedMain } from '../domain/mainClaim'
import { mainEngine } from '../services/mainEngine'
import { confirmOwner, hasBiometrics } from '../services/biometricOwner'
import { useMainPosStore } from '../store/useMainPosStore'
import { usePhoneRecoveryStore } from '../store/usePhoneRecoveryStore'
import { ForgotPin } from './ForgotPin'
import { LogoutMain } from './LogoutMain'

/**
 * "Forgot the PIN? Log out" of the lock screen (the desktop's): the administrator's password gives them a new PIN, or
 * recover it. An account that is not an administrator's gives way to one, which keeps this device's sales. Whoever has
 * neither, or wants another business here, closes the session of the device.
 */
export function RecoverPin({ claimed, onSignIn, onForgotPassword, onCloseShift, onClose }: { onForgotPassword: () => void; claimed: ClaimedMain; onSignIn: () => void; /** The Shift page, once someone unlocks it. */ onCloseShift: () => void; onClose: () => void }) {
  const { t } = useTranslation('mainPos')
  const { status, user, hydrate, logout } = useAuthStore()
  const step = pinRecoveryFor(status, user?.role)
  const clearError = useMainPosStore((s) => s.clearError)
  const { owner, hydrate: loadOwner } = usePhoneRecoveryStore()
  /** Their face or fingerprint was accepted: only the new PIN is left, with or without internet. */
  const [byPhone, setByPhone] = useState(false)
  const [biometrics] = useState(hasBiometrics)
  const [refused, setRefused] = useState(false)
  useEffect(() => void loadOwner(), [loadOwner])
  const close = () => {
    clearError()
    onClose()
  }
  // Signing in needs the whole screen: MainUnlocked shows it, and this again once signed in.
  const asAdmin = async () => {
    await logout()
    onSignIn()
  }

  const askOwner = async (id: string, prompt: string) => {
    setRefused(false)
    const accepted = await confirmOwner(id, prompt)
    setByPhone(accepted)
    setRefused(!accepted)
  }

  // Straight in with the new PIN; if that fails, the lock screen is there to type it.
  const enter = (pin: string) => {
    onClose()
    void posService.unlock(pin).catch(() => {})
  }
  if (byPhone && owner) {
    return (
      <SheetModal visible title={t('pins.forgot')} onClose={close}>
        <NewPin
          onSave={async (pin) => {
            await mainEngine.resetForgottenPin(owner.id, pin)
            enter(pin)
          }}
        />
      </SheetModal>
    )
  }
  return (
    <SheetModal visible title={t('pins.forgot')} onClose={close}>
      {owner && biometrics ? (
        <Button
          icon={ScanFace}
          label={t('phoneLock.recover', { name: owner.name })}
          onPress={() => void askOwner(owner.id, t('phoneLock.recover', { name: owner.name }))}
        />
      ) : null}
      {refused ? <Alert kind="warning" message={t('phoneLock.refused')} /> : null}
      {step === 'wait' ? <LinesSkeleton label={t('common:loading')} /> : null}
      {step === 'offline' ? (
        <>
          <Alert message={t('errors.offline')} />
          <Button label={t('common:retry')} onPress={() => void hydrate()} />
        </>
      ) : null}
      {step === 'notAdmin' ? <Alert kind="info" message={t('pins.needsAdmin')} /> : null}
      {step === 'reset' && user ? <ForgotPin account={{ id: user.id, name: user.name ?? '' }} onForgotPassword={onForgotPassword} onSaved={enter} /> : null}
      {step === 'login' ? <Alert kind="info" message={t('pins.signInFirst')} /> : null}
      {step === 'wait' ? null : (
        <>
          {step === 'login' ? <Button icon={LogIn} label={t('signIn')} onPress={onSignIn} /> : null}
          {step === 'notAdmin' ? <Button icon={LogIn} label={t('pins.asAdmin')} onPress={() => void asAdmin()} /> : null}
          <LogoutMain
            claimed={claimed}
            locked
            onCloseShift={() => {
              close()
              onCloseShift()
            }}
          />
        </>
      )}
    </SheetModal>
  )
}
