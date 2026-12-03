const fold = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()

type Pickable = { id: string; name: string; code: string | null; city: string | null; isActive: boolean }

/** Locations offered by the picker: active ones (plus the selected one even if it was turned off), filtered by a
 * search that ignores case and accents over name, code and city, sorted by name. */
export function pickableLocations<T extends Pickable>(locations: readonly T[], selectedId: string | null, search: string): T[] {
  const q = fold(search.trim())
  return locations
    .filter((l) => l.isActive || l.id === selectedId)
    .filter((l) => !q || fold([l.name, l.code, l.city].filter(Boolean).join(' ')).includes(q))
    .sort((a, b) => a.name.localeCompare(b.name))
}

/** The search box only earns its place with a long list. */
export const SEARCH_THRESHOLD = 6
export const showsSearch = (count: number): boolean => count > SEARCH_THRESHOLD

/** With a single location there is nothing to filter: the picker hides itself. */
export const showsPicker = (locations: readonly { isActive: boolean }[]): boolean => locations.filter((l) => l.isActive).length > 1

/**
 * The location a screen that acts on ONE location uses (restock, quick inventory, stock forms): the one chosen in the
 * picker, or, when the business has a single active location (so the picker is hidden), that one. null = several
 * locations and "All" chosen: the person must pick.
 */
export function effectiveLocationId(locations: readonly { id: string; isActive: boolean }[], selectedId: string | null): string | null {
  if (selectedId) return selectedId
  const active = locations.filter((l) => l.isActive)
  return active.length === 1 ? active[0].id : null
}
