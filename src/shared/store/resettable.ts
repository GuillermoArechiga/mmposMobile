/**
 * Every zustand store that holds business or session data registers a reset
 * here, so logout and account switches clear all of it in one call (a test
 * checks no store is forgotten). Stores themselves never persist tokens.
 */
export type ResetReason = { sessionEnded?: boolean }

const resetters = new Set<(reason: ResetReason) => void>()

export function registerResettableStore(reset: (reason: ResetReason) => void): () => void {
  resetters.add(reset)
  return () => resetters.delete(reset)
}

export function resetAllStores(reason: ResetReason = {}): void {
  for (const reset of resetters) reset(reason)
}

export const resettableStoreCount = (): number => resetters.size
