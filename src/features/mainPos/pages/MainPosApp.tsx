import { useEffect } from 'react'
import { AppState } from 'react-native'
import { useTranslation } from 'react-i18next'
import { Alert } from '@/shared/ui/Alert'
import { Button } from '@/shared/ui/Button'
import { confirmAction } from '@/shared/ui/confirm'
import { LoadingState } from '@/shared/ui/StateViews'
import { Screen } from '@/shared/ui/Screen'
import { AuthShell } from '@/features/auth/components/AuthShell'
import { LoginPage } from '@/features/auth/pages/LoginPage'
import { useAuthStore } from '@/features/auth/store/useAuthStore'
import { useChangeMode } from '@/features/setup/hooks/useChangeMode'
import { isOtherBusiness } from '../domain/mainClaim'
import { useMainPosStore } from '../store/useMainPosStore'
import { ChooseLocationPage } from './ChooseLocationPage'
import { MainConflictPage } from './MainConflictPage'

/** Same pace as the desktop's check. */
const CHECK_EVERY_MS = 10 * 60_000

/** Asks the server now, on returning to the app and every 10 minutes whether this device is still the main. */
function useStillMain(claimedLocationId: string | null) {
  const check = useMainPosStore((s) => s.check)
  useEffect(() => {
    if (!claimedLocationId) return undefined
    const ask = async () => {
      // Opened without internet: pick the session up again once there is a connection.
      if (useAuthStore.getState().status === 'unreachable') await useAuthStore.getState().hydrate()
      if (useAuthStore.getState().status === 'signedIn') await check()
    }
    void ask()
    const timer = setInterval(() => void ask(), CHECK_EVERY_MS)
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void ask()
    })
    return () => {
      clearInterval(timer)
      subscription.remove()
    }
  }, [claimedLocationId, check])
}

/**
 * This device as a location's main POS (D32): sign in, pick the location, and the server confirms no other device is
 * its main. After that it opens without internet.
 */
export function MainPosApp() {
  const { t } = useTranslation('mainPos')
  const status = useAuthStore((s) => s.status)
  const user = useAuthStore((s) => s.user)
  const retrySession = useAuthStore((s) => s.hydrate)
  const logout = useAuthStore((s) => s.logout)
  const { hydrated, hydrate, claimed, conflict } = useMainPosStore()
  const changeMode = useChangeMode()

  useEffect(() => {
    if (!hydrated) void hydrate()
  }, [hydrated, hydrate])
  useStillMain(status === 'signedOut' ? null : (claimed?.locationId ?? null))

  if (!hydrated || status === 'loading') {
    return (
      <Screen>
        <LoadingState />
      </Screen>
    )
  }
  // While it is a main, leaving the mode goes through "stop being the main", which needs the session.
  if (status === 'signedOut') return <LoginPage onBack={claimed ? undefined : () => void changeMode()} />
  if (conflict) return <MainConflictPage conflict={conflict} />
  if (claimed && isOtherBusiness(claimed, user)) {
    return (
      <AuthShell title={t('wrongBusinessTitle')} subtitle={t('wrongBusinessBody', { location: claimed.locationName })}>
        <Button label={t('nav:logout')} onPress={() => void logout()} />
      </AuthShell>
    )
  }
  if (claimed) return <MainReady locationName={claimed.locationName} offline={status === 'unreachable'} />
  if (status === 'unreachable') {
    return (
      <AuthShell title={t('chooseTitle')}>
        <Alert message={t('errors.offline')} />
        <Button label={t('common:retry')} onPress={() => void retrySession()} />
        <Button variant="ghost" label={t('nav:changeMode')} onPress={() => void changeMode()} />
      </AuthShell>
    )
  }
  return <ChooseLocationPage />
}

/** Stands where the POS will be: the selling screens come with the local database. */
function MainReady({ locationName, offline }: { locationName: string; offline: boolean }) {
  const { t } = useTranslation('mainPos')
  const { leave, busy, error } = useMainPosStore()
  const changeMode = useChangeMode()
  return (
    <AuthShell title={t('readyTitle')} subtitle={t('readyBody', { location: locationName })}>
      {offline ? <Alert kind="info" message={t('offline')} /> : null}
      {error ? <Alert message={t(`errors.${error}`)} /> : null}
      <Button
        variant="dangerSoft"
        label={t('leave')}
        loading={busy}
        onPress={() =>
          confirmAction({
            title: t('leaveTitle'),
            body: t('leaveBody', { location: locationName }),
            confirmLabel: t('leave'),
            cancelLabel: t('common:cancel'),
            onConfirm: async () => {
              if (await leave()) await changeMode()
            }
          })
        }
      />
    </AuthShell>
  )
}
