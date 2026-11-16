import { create } from 'zustand'
import { registerResettableStore } from '../../../shared/store/resettable.ts'

type MenuState = { open: boolean; setOpen: (open: boolean) => void }

/** Whether the sidebar menu is showing (it opens from every screen's header). */
export const useMenuStore = create<MenuState>((set) => ({ open: false, setOpen: (open) => set({ open }) }))

registerResettableStore(() => useMenuStore.setState({ open: false }))
