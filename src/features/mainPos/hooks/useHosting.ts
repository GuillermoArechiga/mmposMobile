import { useEffect } from 'react'
import { AppState } from 'react-native'
import { mainEngine } from '../services/mainEngine'

/** The port can still be taken for a moment after stopping. */
const RETRY_MS = 2000

/**
 * Answers the devices linked to this main while `on`. The system closes the connections of an app in the background,
 * so it stops there and starts again on coming back; the linked devices reconnect by themselves.
 */
export function useHosting(on: boolean) {
  useEffect(() => {
    if (!on) return undefined
    const { hosting } = mainEngine
    hosting.start()
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') hosting.stop()
      if (state === 'active') hosting.start()
    })
    const retry = setInterval(() => {
      if (hosting.state() === 'failed' && AppState.currentState === 'active') hosting.start()
    }, RETRY_MS)
    return () => {
      subscription.remove()
      clearInterval(retry)
      hosting.stop()
    }
  }, [on])
}
