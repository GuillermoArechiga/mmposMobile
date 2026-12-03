import { create } from 'zustand'
import { getLocalDb } from '../../../shared/db/database.ts'
import { isDeviceMode, type DeviceMode } from '../domain/modes.ts'

const MODE_KEY = 'device.mode'

type DeviceModeState = {
  mode: DeviceMode | null
  hydrated: boolean
  hydrate: () => Promise<void>
  setMode: (mode: DeviceMode) => Promise<void>
  clearMode: () => Promise<void>
}

/** The device's chosen mode, kept in local settings so the app reopens in it. */
export const useDeviceModeStore = create<DeviceModeState>((set) => ({
  mode: null,
  hydrated: false,

  async hydrate() {
    const { meta } = await getLocalDb()
    const stored = await meta.get(MODE_KEY)
    set({ mode: isDeviceMode(stored) ? stored : null, hydrated: true })
  },
  async setMode(mode) {
    const { meta } = await getLocalDb()
    await meta.set(MODE_KEY, mode)
    set({ mode })
  },
  async clearMode() {
    const { meta } = await getLocalDb()
    await meta.delete(MODE_KEY)
    set({ mode: null })
  }
}))
