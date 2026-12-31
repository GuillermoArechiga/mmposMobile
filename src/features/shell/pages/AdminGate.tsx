import { useEffect, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/shared/ui/Button'
import { Screen } from '@/shared/ui/Screen'
import { Text } from '@/shared/ui/Text'
import { LoadingState } from '@/shared/ui/StateViews'
import { LoginPage } from '@/features/auth/pages/LoginPage'
import { useAuthStore } from '@/features/auth/store/useAuthStore'
import { useLocationStore } from '@/features/location/store/useLocationStore'
import { AppBar } from '@/shared/ui/AppBar'
import { HomeButton } from '@/features/setup/components/HomeButton'
import { useSalesWidget } from '@/features/widget/hooks/useSalesWidget'

/**
 * Everything under /manager passes through here, like the web's ProtectedRoutes: signed out → login,
 * signed in → load the business's locations once and show the screens.
 */
export function AdminGate({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  const status = useAuthStore((s) => s.status)
  const hydrate = useAuthStore((s) => s.hydrate)
  const logout = useAuthStore((s) => s.logout)
  const fetchLocations = useLocationStore((s) => s.fetchLocations)
  useSalesWidget()

  useEffect(() => {
    if (status === 'signedIn') void fetchLocations()
  }, [status, fetchLocations])

  if (status === 'loading') {
    return (
      <Screen>
        <LoadingState />
      </Screen>
    )
  }

  if (status === 'unreachable') {
    return (
      <Screen bar={<AppBar leading={<HomeButton />} />}>
        <Text variant="title">{t('errors:network')}</Text>
        <Button label={t('retry')} onPress={() => void hydrate()} />
        <Button variant="ghost" label={t('nav:logout')} onPress={() => void logout()} />
      </Screen>
    )
  }

  if (status === 'signedOut') return <LoginPage />

  return <>{children}</>
}
