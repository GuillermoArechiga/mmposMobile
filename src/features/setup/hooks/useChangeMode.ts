import { useRouter } from 'expo-router'
import { SETUP_ROUTE } from '../domain/modes'
import { useDeviceModeStore } from '../store/useDeviceModeStore'

/** Back to the mode picker ("what is this device?"): forgets the chosen mode, keeps the link to the main. */
export function useChangeMode() {
  const router = useRouter()
  const clearMode = useDeviceModeStore((s) => s.clearMode)
  return async () => {
    await clearMode()
    router.replace(SETUP_ROUTE)
  }
}
