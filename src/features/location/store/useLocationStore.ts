import { create } from 'zustand'
import { toAppError, type AppError } from '../../../shared/api/errors.ts'
import { getLocalDb } from '../../../shared/db/database.ts'
import { registerResettableStore } from '../../../shared/store/resettable.ts'
import { useAuthStore } from '../../auth/store/useAuthStore.ts'
import { effectiveLocationId } from '../domain/pickerFilter.ts'
import { parseFavorites, sectionLocation, type LocationSection, type SectionLocations } from '../domain/sectionLocation.ts'
import { locationService } from '../services/locationService.ts'
import type { Location } from '../schemas.ts'

type LocationState = {
  locations: Location[]
  /** Set on a main POS: the only location it works for. */
  own: string | null
  chosen: SectionLocations
  favorites: SectionLocations
  loaded: boolean
  error: AppError | null
  fetchLocations: (options?: { force?: boolean }) => Promise<void>
  setOwn: (id: string) => void
  setSectionLocation: (section: LocationSection, id: string | null) => void
  /** What the section opens with from the next time on; what is on screen stays. */
  setFavorite: (section: LocationSection, id: string | null) => Promise<void>
}

/** Kept per user, in this device's settings: another person who signs in here has their own. */
const favoritesKey = (): string | null => {
  const id = useAuthStore.getState().user?.id
  return id ? `locations.favorites.${id}` : null
}

async function savedFavorites(): Promise<SectionLocations> {
  const key = favoritesKey()
  if (!key) return {}
  try {
    const { meta } = await getLocalDb()
    return parseFavorites(await meta.get(key))
  } catch {
    // The pages work without them.
    return {}
  }
}

const initial = { locations: [] as Location[], own: null, chosen: {} as SectionLocations, favorites: {} as SectionLocations, loaded: false, error: null }

/** Same role as the web's useLocationStore: the list, loaded once, and each section's own choice and favorite. */
export const useLocationStore = create<LocationState>((set, get) => ({
  ...initial,

  async fetchLocations({ force = false } = {}) {
    if (!force && get().loaded) return
    try {
      const [locations, favorites] = await Promise.all([locationService.list(), savedFavorites()])
      set({ locations, favorites, loaded: true, error: null })
    } catch (err) {
      set({ error: toAppError(err) })
    }
  },

  setOwn: (id) => set({ own: id }),

  setSectionLocation: (section, id) => set((s) => ({ chosen: { ...s.chosen, [section]: id } })),

  async setFavorite(section, id) {
    set((s) => ({ favorites: { ...s.favorites, [section]: id }, chosen: { ...s.chosen, [section]: sectionLocation(s, section) } }))
    const key = favoritesKey()
    if (!key) return
    const { meta } = await getLocalDb()
    await meta.set(key, JSON.stringify(get().favorites))
  }
}))

registerResettableStore(() => useLocationStore.setState({ ...initial }))

/** What a section shows: a location, or null = all of them. */
export const useSectionLocation = (section: LocationSection): string | null => useLocationStore((s) => sectionLocation(s, section))

/** The location one-location screens act on (see effectiveLocationId): chosen, or the only one there is. */
export const useEffectiveLocationId = (section: LocationSection): string | null => useLocationStore((s) => effectiveLocationId(s.locations, sectionLocation(s, section)))
