import { create } from 'zustand'
import { toAppError, type AppError } from '../../../shared/api/errors.ts'
import { registerResettableStore } from '../../../shared/store/resettable.ts'
import { effectiveLocationId } from '../domain/pickerFilter.ts'
import { locationService } from '../services/locationService.ts'
import type { Location } from '../schemas.ts'

type LocationState = {
  locations: Location[]
  /** null = "All locations" (the web's default). */
  selectedLocationId: string | null
  loaded: boolean
  error: AppError | null
  fetchLocations: (options?: { force?: boolean }) => Promise<void>
  setSelectedLocationId: (id: string | null) => void
}

const initial = { locations: [] as Location[], selectedLocationId: null, loaded: false, error: null }

/** Same role as the web's useLocationStore: the list, loaded once, and the one selection every page shares. */
export const useLocationStore = create<LocationState>((set, get) => ({
  ...initial,

  async fetchLocations({ force = false } = {}) {
    if (!force && get().loaded) return
    try {
      const locations = await locationService.list()
      // A selection that no longer exists falls back to "All".
      const selected = get().selectedLocationId
      set({
        locations,
        loaded: true,
        error: null,
        selectedLocationId: selected && locations.some((l) => l.id === selected) ? selected : null
      })
    } catch (err) {
      set({ error: toAppError(err) })
    }
  },

  setSelectedLocationId: (id) => set({ selectedLocationId: id })
}))

registerResettableStore(() => useLocationStore.setState({ ...initial }))

/** The location one-location screens act on (see effectiveLocationId): chosen, or the only one there is. */
export const useEffectiveLocationId = (): string | null => useLocationStore((s) => effectiveLocationId(s.locations, s.selectedLocationId))
