import { create } from 'zustand'
import { getLocalDb } from '../../../shared/db/database.ts'

const STATION_KEY = 'kitchen.station'

type KitchenStationState = {
  /** A station id, '*' for the whole kitchen, or null while this display has not chosen. */
  stored: string | null
  hydrated: boolean
  hydrate: () => Promise<void>
  choose: (value: string) => Promise<void>
  forget: () => Promise<void>
}

/** The station this kitchen display shows, kept in local settings so it reopens on it (this device's own choice). */
export const useKitchenStationStore = create<KitchenStationState>((set) => ({
  stored: null,
  hydrated: false,

  async hydrate() {
    const { meta } = await getLocalDb()
    set({ stored: (await meta.get(STATION_KEY)) ?? null, hydrated: true })
  },
  async choose(value) {
    const { meta } = await getLocalDb()
    await meta.set(STATION_KEY, value)
    set({ stored: value })
  },
  async forget() {
    const { meta } = await getLocalDb()
    await meta.delete(STATION_KEY)
    set({ stored: null })
  }
}))
