/** The parts of the console that each keep a location of their own, so choosing one never changes another. */
export type LocationSection = 'dashboard' | 'orders' | 'reports' | 'items' | 'inventory'
/** Per section: a location, or null = all of them. */
export type SectionLocations = Partial<Record<LocationSection, string | null>>

type State = {
  locations: readonly { id: string }[]
  /** A main POS works for one location, in every section. */
  own: string | null
  /** Chosen since the app was opened. */
  chosen: SectionLocations
  /** What each section opens with, saved on this device. */
  favorites: SectionLocations
}

/** One that no longer exists counts as "all" (not known until the list arrives). */
const known = ({ locations }: State, id: string | null | undefined): string | null => (id && (locations.length === 0 || locations.some((l) => l.id === id)) ? id : null)

export const favoriteLocation = (state: State, section: LocationSection): string | null => known(state, state.favorites[section])

/** The location a section shows. null = all of them. */
export function sectionLocation(state: State, section: LocationSection): string | null {
  if (state.own) return state.own
  return section in state.chosen ? known(state, state.chosen[section]) : favoriteLocation(state, section)
}

const SECTIONS: readonly LocationSection[] = ['dashboard', 'orders', 'reports', 'items', 'inventory']

/** What was saved on the device, whatever its shape. */
export function parseFavorites(saved: string | null | undefined): SectionLocations {
  try {
    const value = JSON.parse(saved ?? '{}') as Record<string, unknown> | null
    return Object.fromEntries(SECTIONS.flatMap((section) => (typeof value?.[section] === 'string' ? [[section, value[section]]] : [])))
  } catch {
    return {}
  }
}
