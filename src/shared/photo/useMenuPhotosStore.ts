import { create } from 'zustand'
import { getLocalDb } from '../db/database.ts'

const SHOW_KEY = 'pos.menuPhotos'

type MenuPhotosState = {
  /** Show product photos on the selling screens of this device. On until someone turns it off. */
  show: boolean
  hydrate: () => Promise<void>
  setShow: (show: boolean) => Promise<void>
}

/** "Show photos in the menu", kept in local settings: this device's own choice. */
export const useMenuPhotosStore = create<MenuPhotosState>((set) => ({
  show: true,

  async hydrate() {
    const { meta } = await getLocalDb()
    set({ show: (await meta.get(SHOW_KEY)) !== 'off' })
  },
  async setShow(show) {
    set({ show })
    const { meta } = await getLocalDb()
    await meta.set(SHOW_KEY, show ? 'on' : 'off')
  }
}))
