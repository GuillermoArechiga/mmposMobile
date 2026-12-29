import { create } from 'zustand'
import type { EngineStatus, SyncWarning } from '../../../engine/engine.js'
import { registerResettableStore } from '../../../shared/store/resettable.ts'
import type { ClaimedMain } from '../domain/mainClaim.ts'
import { syncProblem, type SyncProblem } from '../domain/syncProblem.ts'

export type MainDataDeps = {
  open: (claimed: ClaimedMain) => Promise<void>
  status: () => EngineStatus
  syncAll: (options: { onTable: (index: number, total: number) => void }) => Promise<string[]>
  takeSyncWarnings: () => SyncWarning[]
  uploadPending: () => Promise<number>
  /** Clears the data to download it again; more than 0 = that many changes are not sent, so nothing was cleared. */
  clearForResync: () => Promise<number>
  bind: (claimed: ClaimedMain) => Promise<void>
  hasOpenShift: (claimed: ClaimedMain) => boolean
  wipe: (claimed: ClaimedMain) => Promise<void>
}

export type MainDataState = {
  /** closed: not opened yet. downloading: the first copy is not complete, so it cannot sell. failed: cannot be read. */
  phase: 'closed' | 'downloading' | 'ready' | 'failed'
  /** What is on this device; null until it is open. */
  data: EngineStatus | null
  syncing: boolean
  progress: { done: number; total: number } | null
  problem: SyncProblem | null
  lastSyncAt: number | null
  /** What the server could not save as it was sent, until someone closes it. */
  warnings: SyncWarning[]
  dismissWarnings: () => void
  open: (claimed: ClaimedMain) => Promise<void>
  /** Sends and fetches everything. A call while one is running does nothing. */
  sync: () => Promise<void>
  /**
   * Clears this device's copy and downloads it again. Null once it is back, or why nothing was cleared. A download cut
   * halfway leaves `phase` in 'downloading', and the next sync goes on with it.
   */
  resync: () => Promise<SyncProblem | { unsent: number } | null>
  /** There is no way to even try a sync (opened without internet): says so, and counts what is waiting. */
  offline: () => void
  /** Tries to send what is waiting: how many changes only this device has, or null if its data cannot be read. */
  unsent: (claimed: ClaimedMain) => Promise<number | null>
  /** Is a shift still open here? False when the data cannot be read: `unsent` is what tells that. */
  hasOpenShift: (claimed: ClaimedMain) => Promise<boolean>
  wipe: (claimed: ClaimedMain) => Promise<void>
}

const initial = {
  phase: 'closed' as const,
  data: null,
  syncing: false,
  progress: null,
  problem: null,
  lastSyncAt: null,
  warnings: []
}

/** The main POS's own data: opened once, kept in step with the server, wiped when the device stops being the main. */
export function createMainDataStore(engine: MainDataDeps) {
  let opened: ClaimedMain | null = null
  // Opening, syncing, sending and wiping never overlap: a wipe waits for the sync that is writing.
  let queue: Promise<unknown> = Promise.resolve()
  const inTurn = <T>(fn: () => Promise<T>): Promise<T> => {
    const run = queue.then(fn, fn)
    queue = run.catch(() => {})
    return run
  }

  const store = create<MainDataState>((set, get) => {
    const refresh = () => {
      const data = engine.status()
      set({ data, phase: data.downloaded ? 'ready' : 'downloading' })
    }
    /** Sellable only once the device row says for which location: the services read it from there. */
    const settle = async (claimed: ClaimedMain) => {
      if (engine.status().downloaded) await engine.bind(claimed)
      refresh()
    }
    const openNow = async (claimed: ClaimedMain) => {
      if (opened) {
        if (opened === claimed) return
        // The same location, sold another way: store or restaurant.
        opened = claimed
        return settle(claimed)
      }
      try {
        await engine.open(claimed)
        opened = claimed
        await settle(claimed)
      } catch (err) {
        console.warn('The main POS database did not open:', err instanceof Error ? err.message : err)
        opened = null
        set({ phase: 'failed' })
      }
    }

    const syncNow = async () => {
      if (!opened) return
      try {
        const failed = await engine.syncAll({
          onTable: (done, total) => set({ progress: { done, total } })
        })
        await settle(opened)
        set(failed.length ? { problem: 'partial' } : { problem: null, lastSyncAt: Date.now() })
      } catch (err) {
        set({ problem: syncProblem(err) })
        refresh()
      }
      const warnings = engine.takeSyncWarnings()
      if (warnings.length) set({ warnings: [...get().warnings, ...warnings] })
    }
    const busyWhile = async <T>(fn: () => Promise<T>): Promise<T> => {
      set({ syncing: true })
      try {
        return await inTurn(fn)
      } finally {
        set({ syncing: false, progress: null })
      }
    }

    return {
      ...initial,

      dismissWarnings: () => set({ warnings: [] }),

      open: (claimed) => inTurn(() => openNow(claimed)),

      async sync() {
        if (!get().syncing) await busyWhile(syncNow)
      },

      resync: () =>
        busyWhile(async () => {
          try {
            const unsent = await engine.clearForResync()
            refresh()
            if (unsent) return { unsent }
          } catch (err) {
            return syncProblem(err)
          }
          await syncNow()
          return null
        }),

      offline() {
        if (!opened || get().syncing) return
        set({ problem: 'offline' })
        refresh()
      },

      unsent: (claimed) =>
        inTurn(async () => {
          await openNow(claimed)
          if (!opened) return null
          const pending = await engine.uploadPending()
          refresh()
          return pending
        }),

      hasOpenShift: (claimed) =>
        inTurn(async () => {
          await openNow(claimed)
          return opened !== null && engine.hasOpenShift(claimed)
        }),

      wipe: (claimed) =>
        inTurn(async () => {
          opened = null
          await engine.wipe(claimed)
          set(initial)
        })
    }
  })

  // Signing out does not touch the location's data (it may hold unsent sales): only wipe() does.
  registerResettableStore(() => store.setState({ problem: null }))
  return store
}
