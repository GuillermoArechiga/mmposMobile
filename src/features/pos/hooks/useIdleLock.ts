import { useCallback, useEffect, useRef } from 'react'
import { posService } from '../services/posService'

/**
 * Locks the till after `idleMs` without a touch. What it returns goes on the view around everything: it sees every
 * touch first and takes none. `onTouch` hears them too.
 */
export function useIdleLock(idleMs: number, onTouch?: () => void) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const restart = useCallback(() => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => posService.lock('idle'), idleMs)
  }, [idleMs])
  useEffect(() => {
    restart()
    return () => {
      if (timer.current) clearTimeout(timer.current)
    }
  }, [restart])

  return {
    onStartShouldSetResponderCapture: () => {
      restart()
      onTouch?.()
      return false
    }
  }
}
