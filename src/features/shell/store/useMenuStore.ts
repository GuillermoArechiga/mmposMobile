import { create } from 'zustand'
import { registerResettableStore } from '../../../shared/store/resettable.ts'

type MenuState = {
  open: boolean
  /** Route the drawer is navigating to; it stays open until that screen is mounted. */
  pending: string | null
  setOpen: (open: boolean) => void
  startNavigation: (route: string) => void
  /** The pending screen is showing (or took too long): close the drawer over it. */
  settle: () => void
}

/** Whether the sidebar menu is showing, and where it is taking the person. */
export const useMenuStore = create<MenuState>((set) => ({
  open: false,
  pending: null,
  setOpen: (open) => set({ open, pending: null }),
  startNavigation: (route) => set({ pending: route }),
  settle: () => set({ open: false, pending: null })
}))

registerResettableStore(() => useMenuStore.setState({ open: false, pending: null }))
