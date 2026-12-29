import { useEffect } from 'react'
import { AppState } from 'react-native'
import { useLanguageStore } from '@/i18n/languageStore'
import { widgetStore } from '@/shared/widget/widgetStore'
import { useAuthStore } from '@/features/auth/store/useAuthStore'
import { useLocationStore, useSectionLocation } from '@/features/location/store/useLocationStore'
import { widgetService } from '../services/widgetService'

/**
 * Keeps the home screen widget on the signed-in account, the chosen location and the app's language, and asks for
 * fresh numbers on the way out of the app. Signing out empties it (tokenStore.clear).
 */
export function useSalesWidget(): void {
  const user = useAuthStore((s) => (s.status === 'signedIn' ? s.user : null))
  const locationId = useSectionLocation('dashboard')
  const loaded = useLocationStore((s) => s.loaded)
  const lang = useLanguageStore((s) => s.language)
  const businessId = user?.businessId ?? user?.business?.id
  const owner = user && businessId ? `${user.id}:${businessId}` : null

  useEffect(() => {
    if (owner && loaded) void widgetService.publish({ owner, locationId, lang })
  }, [owner, loaded, locationId, lang])

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'inactive') widgetStore.reload()
    })
    return () => subscription.remove()
  }, [])
}
