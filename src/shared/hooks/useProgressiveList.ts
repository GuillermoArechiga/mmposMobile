import { createContext, useContext, useEffect, useState } from 'react'

type Listener = () => void

/** The page's "the user is near the bottom" signal, provided by the scrolling page (AppScreen). */
export type ScrollEnd = { subscribe: (listener: Listener) => () => void }

export const ScrollEndContext = createContext<ScrollEnd | null>(null)

/** For the page: one stable signal; `notify` is called from its onScroll when the bottom is near. */
export function createScrollEnd(): ScrollEnd & { notify: () => void } {
  const listeners = new Set<Listener>()
  return {
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    notify: () => listeners.forEach((l) => l())
  }
}

/**
 * Draws a long list a chunk at a time: the first `step` rows at once, the next chunk each time the page scrolls near
 * its end. Opening a page or changing a filter then costs one chunk, not the whole catalogue. `resetKey` (the
 * filters) starts again from the first chunk; a background refresh of the same list keeps what is already shown.
 */
export function useProgressiveList<T>(rows: readonly T[], resetKey: string, step = 30): readonly T[] {
  const [limit, setLimit] = useState(step)
  const [limitFor, setLimitFor] = useState(resetKey)
  if (limitFor !== resetKey) {
    setLimitFor(resetKey)
    setLimit(step)
  }

  const scrollEnd = useContext(ScrollEndContext)
  const total = rows.length
  useEffect(() => scrollEnd?.subscribe(() => setLimit((n) => (n < total ? n + step : n))), [scrollEnd, total, step])

  // Without a scrolling page to tell us, show everything (never hide rows with no way to reach them).
  return scrollEnd ? rows.slice(0, limit) : rows
}
