import { create } from 'zustand'
import { registerResettableStore } from '../store/resettable.ts'

/** Who is unlocked on a handheld, as the main reported it (never credentials). */
export type StaffUser = { id: string; name: string; lastName: string | null; role: string; locationId: string | null; permissions?: string[] | null }

type StaffSessionState = {
  /** Session id from the main's `staff:unlock`, sent as `x-staff-session`. Memory only: a restart starts locked. */
  session: string | null
  user: StaffUser | null
  /** Why the pad is showing (for the message): the main ended the session, or someone locked it. */
  lockedBy: 'start' | 'idle' | 'main' | 'user'
  start: (session: string, user: StaffUser) => void
  end: (by: 'idle' | 'main' | 'user') => void
}

/**
 * The handheld's staff session (D19). Pure state: the unlock call lives in the POS feature, and the `/rpc` client
 * reads `session` and calls `end('main')` when the main answers 423.
 */
export const useStaffSession = create<StaffSessionState>((set) => ({
  session: null,
  user: null,
  lockedBy: 'start',
  start: (session, user) => set({ session, user }),
  end: (by) => set((s) => (s.session || s.user ? { session: null, user: null, lockedBy: by } : s))
}))

registerResettableStore(() => useStaffSession.setState({ session: null, user: null, lockedBy: 'start' }))
