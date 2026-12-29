import { useEffect, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert } from '@/shared/ui/Alert'
import { Button } from '@/shared/ui/Button'
import { LoadingState } from '@/shared/ui/StateViews'
import { Screen } from '@/shared/ui/Screen'
import { AuthShell } from '@/features/auth/components/AuthShell'
import { LoginPage } from '@/features/auth/pages/LoginPage'
import { useAuthStore } from '@/features/auth/store/useAuthStore'
import { useChangeMode } from '@/features/setup/hooks/useChangeMode'
import { LogoutMain } from '../components/LogoutMain'
import { isOtherBusiness, isPlatformAccount } from '../domain/mainClaim'
import { useHosting } from '../hooks/useHosting'
import { useMainUpkeep } from '../hooks/useMainUpkeep'
import { useMainDataStore } from '../store/useMainDataStore'
import { useMainPosStore } from '../store/useMainPosStore'
import { ChooseLocationPage } from './ChooseLocationPage'
import { MainConflictPage } from './MainConflictPage'
import { MainHomePage } from './MainHomePage'
import { MainUnlocked } from './MainUnlocked'

/**
 * Everything under /main passes through here. This device as a location's main POS (D32): sign in, pick the location, and the server confirms no other device is
 * its main. From then on neither the internet nor an expired session closes it: they only stop it from sending.
 * `children` are its pages, for whoever unlocks it.
 */
export function MainGate({ children }: { children: ReactNode }) {
  const { t } = useTranslation('mainPos')
  const status = useAuthStore((s) => s.status)
  const user = useAuthStore((s) => s.user)
  const retrySession = useAuthStore((s) => s.hydrate)
  const logout = useAuthStore((s) => s.logout)
  const { hydrated, hydrate, claimed, conflict } = useMainPosStore()
  const ready = useMainDataStore((s) => s.phase === 'ready')
  const ended = useMainDataStore((s) => s.data?.subscriptionEnded ?? null)
  const [aboutDevice, setAboutDevice] = useState(false)
  const changeMode = useChangeMode()

  useEffect(() => {
    if (!hydrated) void hydrate()
  }, [hydrated, hydrate])
  useMainUpkeep(claimed)
  // A main that was replaced answers nobody: the linked devices would write where the location no longer reads.
  // Nor does one whose subscription ended: linked devices would go on selling through it.
  useHosting(ready && claimed !== null && conflict === null && !ended && !isOtherBusiness(claimed, user))

  if (hydrated && conflict) return <MainConflictPage conflict={conflict} />
  if (hydrated && claimed) {
    if (!isOtherBusiness(claimed, user)) {
      if (ready && !aboutDevice) {
        return (
          <MainUnlocked claimed={claimed} onDevice={() => setAboutDevice(true)}>
            {children}
          </MainUnlocked>
        )
      }
      return <MainHomePage claimed={claimed} onBack={ready ? () => setAboutDevice(false) : undefined} />
    }
    return (
      <AuthShell title={t('wrongBusinessTitle')} subtitle={t('wrongBusinessBody', { location: claimed.locationName })}>
        <Button label={t('otherAccount')} onPress={() => void logout()} />
        <LogoutMain claimed={claimed} locked />
      </AuthShell>
    )
  }
  if (!hydrated || status === 'loading') {
    return (
      <Screen>
        <LoadingState />
      </Screen>
    )
  }
  if (status === 'signedOut') return <LoginPage onBack={() => void changeMode()} />
  if (status === 'unreachable') {
    return (
      <AuthShell title={t('chooseTitle')}>
        <Alert message={t('errors.offline')} />
        <Button label={t('common:retry')} onPress={() => void retrySession()} />
        <Button variant="ghost" label={t('nav:changeMode')} onPress={() => void changeMode()} />
      </AuthShell>
    )
  }
  if (isPlatformAccount(user)) {
    return (
      <AuthShell title={t('chooseTitle')}>
        <Alert message={t('platformAccount')} />
        <Button label={t('nav:logout')} onPress={() => void logout()} />
      </AuthShell>
    )
  }
  return <ChooseLocationPage />
}
