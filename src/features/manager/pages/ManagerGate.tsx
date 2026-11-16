import { useEffect, type ReactNode } from 'react'
import { useRouter } from 'expo-router'
import { useLinkStore } from '@/shared/lan/linkStore'
import { LoadingState } from '@/shared/ui/StateViews'
import { Screen } from '@/shared/ui/Screen'
import { LinkPage } from '@/features/link/pages/LinkPage'
import { useBusinessStore } from '@/features/business/store/useBusinessStore'
import { SETUP_ROUTE } from '@/features/setup/domain/modes'
import { useDeviceModeStore } from '@/features/setup/store/useDeviceModeStore'

/**
 * Everything under /manager passes through here: not linked → link screen;
 * linked → learn the business (language, currency, locations) from the main device
 * and render the tabs.
 */
export function ManagerGate({ children }: { children: ReactNode }) {
  const router = useRouter()
  const status = useLinkStore((s) => s.status)
  const businessStatus = useBusinessStore((s) => s.status)
  const load = useBusinessStore((s) => s.load)
  const clearMode = useDeviceModeStore((s) => s.clearMode)

  useEffect(() => {
    if (status === 'linked' && businessStatus === 'idle') void load()
  }, [status, businessStatus, load])

  if (status === 'loading') {
    return (
      <Screen>
        <LoadingState />
      </Screen>
    )
  }

  if (status === 'unlinked') {
    return (
      <LinkPage
        onBack={() => {
          void clearMode()
          router.replace(SETUP_ROUTE)
        }}
      />
    )
  }

  return <>{children}</>
}
