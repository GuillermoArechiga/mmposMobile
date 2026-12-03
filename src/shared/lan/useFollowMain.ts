import { useEffect } from 'react'
import { AppState } from 'react-native'
import { AppError } from '../api/errors.ts'
import { useLinkStore } from './linkStore.ts'

const EVERY_MS = 10_000

/**
 * Keeps what the phone knows about its main up to date (its name and kind of business, which can be changed on the
 * main at any time): asks now, every few seconds and whenever the app comes back to the front.
 */
export function useFollowMain(linked: boolean) {
  const refreshHealth = useLinkStore((s) => s.refreshHealth)
  const relocate = useLinkStore((s) => s.relocate)
  useEffect(() => {
    if (!linked) return undefined
    const ask = () => {
      refreshHealth().catch((err) => {
        // Off, or at a new address: keep what we knew and look for it.
        if (err instanceof AppError && err.isConnectivity) void relocate()
      })
    }
    ask()
    const timer = setInterval(ask, EVERY_MS)
    const front = AppState.addEventListener('change', (state) => {
      if (state === 'active') ask()
    })
    return () => {
      clearInterval(timer)
      front.remove()
    }
  }, [linked, refreshHealth, relocate])
}
