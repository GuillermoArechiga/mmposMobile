import { create } from 'zustand'
import { getLocalDb } from '../../../shared/db/database.ts'
import { toAppError, type AppError } from '../../../shared/api/errors.ts'
import { useFormatSettings } from '../../../shared/format/formatSettings.ts'
import { registerResettableStore } from '../../../shared/store/resettable.ts'
import { useLanguageStore } from '../../../i18n/languageStore.ts'
import { pickLocationId } from '../domain/selectLocation.ts'
import { businessService } from '../services/businessService.ts'
import type { Location, StationContext } from '../schemas.ts'

const LOCATION_KEY = 'manager.locationId'

type BusinessState = {
  status: 'idle' | 'loading' | 'ready' | 'error'
  error: AppError | null
  context: StationContext | null
  locations: Location[]
  locationId: string | null
  /** Learn the business (name, language, currency) and its locations from the main device. */
  load: () => Promise<void>
  /** Re-read business and locations after an edit, without blanking the screens. */
  refresh: () => Promise<void>
  selectLocation: (id: string) => Promise<void>
}

const initial = {
  status: 'idle' as const,
  error: null,
  context: null,
  locations: [] as Location[],
  locationId: null
}

export const useBusinessStore = create<BusinessState>((set, get) => ({
  ...initial,

  async load() {
    if (get().status === 'loading') return
    set({ status: 'loading', error: null })
    try {
      const [context, locations, db] = await Promise.all([
        businessService.getContext(),
        businessService.getLocations(),
        getLocalDb()
      ])
      const saved = await db.meta.get(LOCATION_KEY)
      const locationId = pickLocationId(locations, saved, context.device?.locationId ?? null)

      // The business decides the language and currency (unless the person chose one on this phone).
      useLanguageStore.getState().setBusinessLanguage(context.business?.language)
      useFormatSettings.getState().setCurrency(context.business?.currency)

      set({ status: 'ready', context, locations, locationId, error: null })
    } catch (err) {
      set({ status: 'error', error: toAppError(err) })
    }
  },

  async refresh() {
    try {
      const [context, locations] = await Promise.all([businessService.getContext(), businessService.getLocations()])
      useLanguageStore.getState().setBusinessLanguage(context.business?.language)
      useFormatSettings.getState().setCurrency(context.business?.currency)
      set({
        context,
        locations,
        locationId: pickLocationId(locations, get().locationId, context.device?.locationId ?? null)
      })
    } catch {
      /* keep what is on screen; the next screen load reports connectivity problems */
    }
  },

  async selectLocation(id) {
    const { meta } = await getLocalDb()
    await meta.set(LOCATION_KEY, id)
    set({ locationId: id })
  }
}))

registerResettableStore(() => useBusinessStore.setState({ ...initial }))
