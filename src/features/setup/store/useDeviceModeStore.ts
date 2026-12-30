import { create } from 'zustand'
import { getLocalDb } from '../../../shared/db/database.ts'
import { isDeviceMode, type DeviceMode } from '../domain/modes.ts'

const MODE_KEY = 'device.mode'
const LAST_KEY = 'device.lastMode'

type DeviceModeState = {
  mode: DeviceMode | null
  /** The one used last, marked on the main menu (null: never chosen). */
  lastMode: DeviceMode | null
  hydrated: boolean
  hydrate: () => Promise<void>
  setMode: (mode: DeviceMode) => Promise<void>
  clearMode: () => Promise<void>
}

/** The device's chosen mode, kept in local settings so the app reopens in it. */
export const useDeviceModeStore = create<DeviceModeState>((set) => ({
  mode: null,
  lastMode: null,
  hydrated: false,

  async hydrate() {
    const { meta } = await getLocalDb()
    const [stored, last] = await Promise.all([meta.get(MODE_KEY), meta.get(LAST_KEY)])
    const mode = isDeviceMode(stored) ? stored : null
    set({ mode, lastMode: isDeviceMode(last) ? last : mode, hydrated: true })
  },
  async setMode(mode) {
    const { meta } = await getLocalDb()
    await Promise.all([meta.set(MODE_KEY, mode), meta.set(LAST_KEY, mode)])
    set({ mode, lastMode: mode })
  },
  async clearMode() {
    const { meta } = await getLocalDb()
    await meta.delete(MODE_KEY)
    set({ mode: null })
  }
}))
