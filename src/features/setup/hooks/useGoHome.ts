import { useRouter } from 'expo-router'
import { posService } from '@/features/pos/services/posService'
import { SETUP_ROUTE } from '../domain/modes'
import { useDeviceModeStore } from '../store/useDeviceModeStore'

/**
 * To the main menu, where this device is given another use. The account stays signed in and the link to the main device
 * stays; whoever was unlocked with a PIN is locked out, and their sale waits on the main device.
 */
export function useGoHome() {
  const router = useRouter()
  const clearMode = useDeviceModeStore((s) => s.clearMode)
  return async () => {
    posService.lock('user')
    await clearMode()
    router.replace(SETUP_ROUTE)
  }
}
