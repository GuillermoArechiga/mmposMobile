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
  /** Retail: THIS phone's open sale (never the location's shared cart, which the desktop till uses). */
  saleId: string | null
  setSaleId: (id: string | null) => void
  setContext: (input: { kind: PosKind; locationId: string | null; businessName: string | null; mainName: string | null }) => void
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
  saleId: null,
  setSaleId: (saleId) => set({ saleId }),
  setContext: (input) => set(input),
  bump: () => set((s) => ({ liveTick: s.liveTick + 1 })),
  setLiveDown: (liveDown) => set({ liveDown })
}))

registerResettableStore(() =>
  usePosSession.setState({
    kind: 'retail',
    locationId: null,
    businessName: null,
    mainName: null,
    liveTick: 0,
    liveDown: false,
    saleId: null
  })
)
