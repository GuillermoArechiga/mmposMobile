/** Adds or removes `id` from a selection (checkbox lists), keeping the others in order. */
export const toggleId = (ids: readonly string[], id: string): string[] => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id])

/** Adds an item to the pending list once (picking it twice does nothing). */
export function addPending<T extends { id: string }>(pending: readonly T[], item: T): T[] {
  return pending.some((p) => p.id === item.id) ? [...pending] : [...pending, item]
}

/** i18n key + count for "currently at every location" / "currently at N location(s)". */
export const currentLocationsHint = (locationIds: readonly string[]): { key: 'bulkLocationsCurrentlyEverywhere' | 'bulkLocationsCurrentlyCount'; count: number } =>
  locationIds.length === 0 ? { key: 'bulkLocationsCurrentlyEverywhere', count: 0 } : { key: 'bulkLocationsCurrentlyCount', count: locationIds.length }
