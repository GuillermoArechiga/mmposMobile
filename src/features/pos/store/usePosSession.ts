import { create } from 'zustand'
import { registerResettableStore } from '../../../shared/store/resettable.ts'
import type { PosKind } from '../domain/menu.ts'

type PosSessionState = {
  /** Restaurant or retail: the main's device.posType. */
  kind: PosKind
  locationId: string | null
  businessName: string | null
  mainName: string | null
  /** Bumped whenever the main says something changed (/ws refetch): screens refetch on change. */
  liveTick: number
  /** The live connection to the main is down (shown as a banner; calls still try). */
  liveDown: boolean
  /** This device is the main itself: every sale in progress is its own, so it shows them all, not only the held ones. */
  isMain: boolean
  /** Retail: THIS phone's open sale (never the location's shared cart, which the desktop till uses). */
  saleId: string | null
  /** Restaurant: the area this device looks at. Kept here so opening a table, or the lock screen, does not lose it. */
  area: string | null
  setSaleId: (id: string | null) => void
  setArea: (area: string) => void
  setContext: (input: { kind: PosKind; locationId: string | null; businessName: string | null; mainName: string | null; isMain?: boolean }) => void
  bump: () => void
  setLiveDown: (down: boolean) => void
}

/** What the handheld learned from the main for this session (nothing here outlives an unlink). */
export const usePosSession = create<PosSessionState>((set) => ({
  kind: 'retail',
  locationId: null,
  businessName: null,
  mainName: null,
  liveTick: 0,
  liveDown: false,
  isMain: false,
  saleId: null,
  area: null,
  setSaleId: (saleId) => set({ saleId }),
  setArea: (area) => set({ area }),
  setContext: ({ isMain = false, ...input }) => set({ ...input, isMain }),
  bump: () => set((s) => ({ liveTick: s.liveTick + 1 })),
  setLiveDown: (liveDown) => set({ liveDown })
}))

registerResettableStore(({ sessionEnded }) => {
  // A main POS keeps selling when its cloud session ends: it is still the main, with the same sale in progress.
  if (sessionEnded && usePosSession.getState().isMain) return
  usePosSession.setState({
    kind: 'retail',
    locationId: null,
    businessName: null,
    mainName: null,
    liveTick: 0,
    liveDown: false,
    isMain: false,
    saleId: null,
    area: null
  })
})
