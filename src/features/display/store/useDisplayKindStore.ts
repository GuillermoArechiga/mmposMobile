import { create } from 'zustand'
import { getLocalDb } from '../../../shared/db/database.ts'

/** What a secondary display shows: the customer's own screen, or the POS summary for the staff. */
export const DISPLAY_KINDS = ['customer', 'summary'] as const
export type DisplayKind = (typeof DISPLAY_KINDS)[number]
export const isDisplayKind = (value: unknown): value is DisplayKind => typeof value === 'string' && (DISPLAY_KINDS as readonly string[]).includes(value)

const KIND_KEY = 'display.kind'

type DisplayKindState = {
  kind: DisplayKind | null
  hydrated: boolean
  hydrate: () => Promise<void>
  setKind: (kind: DisplayKind) => Promise<void>
  clearKind: () => Promise<void>
}

/** The screen this device was set up to show, kept in local settings so it reopens on it (this device's own choice). */
export const useDisplayKindStore = create<DisplayKindState>((set) => ({
  kind: null,
  hydrated: false,

  async hydrate() {
    const { meta } = await getLocalDb()
    const stored = await meta.get(KIND_KEY)
    set({ kind: isDisplayKind(stored) ? stored : null, hydrated: true })
  },
  async setKind(kind) {
    const { meta } = await getLocalDb()
    await meta.set(KIND_KEY, kind)
    set({ kind })
  },
  async clearKind() {
    const { meta } = await getLocalDb()
    await meta.delete(KIND_KEY)
    set({ kind: null })
  }
}))
