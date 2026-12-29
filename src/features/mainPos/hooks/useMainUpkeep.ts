import { useEffect } from 'react'
import { AppState } from 'react-native'
import { useAuthStore } from '@/features/auth/store/useAuthStore'
import { isOtherBusiness, type ClaimedMain } from '../domain/mainClaim'
import { useMainDataStore } from '../store/useMainDataStore'
import { useMainPosStore } from '../store/useMainPosStore'

/** The desktop's pace for both. */
const SYNC_EVERY_MS = 25_000
const CHECK_EVERY_MS = 10 * 60_000

/** Signed in with an account this device may sync with? Never sends one business's sales with another's session. */
async function canReachServer(claimed: ClaimedMain): Promise<boolean> {
  // Opened without internet: pick the session up again once there is a connection.
  if (useAuthStore.getState().status === 'unreachable') await useAuthStore.getState().hydrate()
  const { status, user } = useAuthStore.getState()
  return status === 'signedIn' && !isOtherBusiness(claimed, user)
}

/**
 * While this device is a main: opens its data, keeps it in step with the server, and asks whether it is still the
 * main. All of it now, on returning to the app, on signing in and on a timer. A main that was replaced keeps sending
 * what it had not sent.
 */
export function useMainUpkeep(claimed: ClaimedMain | null) {
  const signedIn = useAuthStore((s) => s.status === 'signedIn')
  useEffect(() => {
    if (!claimed) return undefined
    const sync = async () => {
      if (await canReachServer(claimed)) await useMainDataStore.getState().sync()
      else if (useAuthStore.getState().status === 'unreachable') useMainDataStore.getState().offline()
    }
    const check = async () => {
      if (await canReachServer(claimed)) await useMainPosStore.getState().check()
    }
    const everything = async () => {
      await useMainDataStore.getState().open(claimed)
      await check()
      await sync()
    }
    void everything()
    const syncTimer = setInterval(() => void sync(), SYNC_EVERY_MS)
    const checkTimer = setInterval(() => void check(), CHECK_EVERY_MS)
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void everything()
    })
    return () => {
      clearInterval(syncTimer)
      clearInterval(checkTimer)
      subscription.remove()
    }
  }, [claimed, signedIn])
}
