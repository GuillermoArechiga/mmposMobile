/**
 * Every zustand store that holds business or session data registers a reset
 * here, so logout and account switches clear all of it in one call (a test
 * checks no store is forgotten). Stores themselves never persist tokens.
 */
const resetters = new Set<() => void>()

export function registerResettableStore(reset: () => void): () => void {
  resetters.add(reset)
  return () => resetters.delete(reset)
}

export function resetAllStores(): void {
  for (const reset of resetters) reset()
}

export const resettableStoreCount = (): number => resetters.size
