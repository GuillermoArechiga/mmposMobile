/**
 * Last good answer per query key, kept in memory only (secondaries hold no
 * business database, D17): switching tabs shows the previous data instantly
 * while the fresh answer loads. Cleared on unlink / account switch.
 */
/** Keys change with every update of a screen that stays open all day: the oldest ones go. */
const MAX_ENTRIES = 100
const entries = new Map<string, { data: unknown; savedAt: number }>()

export const memoryCache = {
  get<T>(key: string): { data: T; savedAt: number } | null {
    return (entries.get(key) as { data: T; savedAt: number } | undefined) ?? null
  },
  put<T>(key: string, data: T, now: number = Date.now()): number {
    entries.delete(key)
    entries.set(key, { data, savedAt: now })
    if (entries.size > MAX_ENTRIES) entries.delete(entries.keys().next().value as string)
    return now
  },
  clear(): void {
    entries.clear()
  },
  size: (): number => entries.size
}
