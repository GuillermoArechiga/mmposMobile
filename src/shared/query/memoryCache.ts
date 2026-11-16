/**
 * Last good answer per query key, kept in memory only (secondaries hold no
 * business database, D17): switching tabs shows the previous data instantly
 * while the fresh answer loads. Cleared on unlink / account switch.
 */
const entries = new Map<string, { data: unknown; savedAt: number }>()

export const memoryCache = {
  get<T>(key: string): { data: T; savedAt: number } | null {
    return (entries.get(key) as { data: T; savedAt: number } | undefined) ?? null
  },
  put<T>(key: string, data: T, now: number = Date.now()): number {
    entries.set(key, { data, savedAt: now })
    return now
  },
  clear(): void {
    entries.clear()
  },
  size: (): number => entries.size
}
