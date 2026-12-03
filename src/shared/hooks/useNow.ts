import { useEffect, useState } from 'react'

/** The current time, refreshed every `intervalMs`, so "open for 12 min" keeps counting while a screen stays up. */
export function useNow(intervalMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs)
    return () => clearInterval(id)
  }, [intervalMs])
  return now
}
