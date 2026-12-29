import { LogOut } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { Alert } from '@/shared/ui/Alert'
import { Button } from '@/shared/ui/Button'
import { confirmAction } from '@/shared/ui/confirm'
import { SheetModal } from '@/shared/ui/SheetModal'
import { LinesSkeleton } from '@/shared/ui/Skeleton'
import { useAuthStore } from '@/features/auth/store/useAuthStore'
import { posService } from '@/features/pos/services/posService'
import { pinRecoveryFor } from '../domain/pinRecovery'
import { ForgotPin } from './ForgotPin'

/**
 * "Forgot the PIN? Log out" of the lock screen (the desktop's): the administrator's password gives them a new PIN, or
 * they sign out to use another account. Signing out keeps this device's sales.
 */
export function RecoverPin({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation('mainPos')
  const { status, user, hydrate, logout } = useAuthStore()
  const step = pinRecoveryFor(status, user?.role)
  // Signing in needs the whole screen: MainUnlocked shows it, and this again once signed in.
  if (step === 'login') return null

  // Straight in with the new PIN; if that fails, the lock screen is there to type it.
  const enter = (pin: string) => {
    onClose()
    void posService.unlock(pin).catch(() => {})
  }
  return (
    <SheetModal visible title={t('pins.forgot')} onClose={onClose}>
      {step === 'wait' ? <LinesSkeleton label={t('common:loading')} /> : null}
      {step === 'offline' ? (
        <>
          <Alert message={t('errors.offline')} />
          <Button label={t('common:retry')} onPress={() => void hydrate()} />
        </>
      ) : null}
      {step === 'notAdmin' ? <Alert kind="info" message={t('pins.needsAdmin')} /> : null}
      {step === 'reset' && user ? <ForgotPin account={{ id: user.id, name: user.name ?? '' }} onSaved={enter} /> : null}
      {step === 'wait' ? null : (
        <Button
          variant="dangerSoft"
          icon={LogOut}
          label={t('nav:logout')}
          onPress={() =>
            confirmAction({
              title: t('nav:logout'),
              body: t('pins.logoutBody'),
              confirmLabel: t('nav:logout'),
              cancelLabel: t('common:cancel'),
              onConfirm: () => logout()
            })
          }
        />
      )}
    </SheetModal>
  )
}
