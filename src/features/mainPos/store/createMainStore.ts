import { create } from 'zustand'
import { toAppError } from '../../../shared/api/errors.ts'
import { registerResettableStore } from '../../../shared/store/resettable.ts'
import { conflictFrom, mainErrorKey, parseClaimed, type ClaimedMain, type MainErrorKey, type MainTarget } from '../domain/mainClaim.ts'
import type { MainInfo } from '../schemas.ts'

const CLAIM_KEY = 'main.claim'

export type MainStoreDeps = {
  service: {
    status: (locationId: string) => Promise<{ isMain: boolean; main?: MainInfo | null }>
    claim: (target: MainTarget) => Promise<{ deviceId: string }>
    transfer: (target: MainTarget, password: string) => Promise<{ deviceId: string }>
    release: () => Promise<unknown>
  }
  meta: () => Promise<{ get: (key: string) => Promise<string | null>; set: (key: string, value: string) => Promise<void>; delete: (key: string) => Promise<void> }>
}

/** Another device is the main. setup: while choosing a location. startup: it replaced this one. */
export type MainConflict = { main: MainInfo; target: MainTarget; source: 'setup' | 'startup' }

export type MainState = {
  hydrated: boolean
  claimed: ClaimedMain | null
  conflict: MainConflict | null
  busy: boolean
  error: MainErrorKey | null
  hydrate: () => Promise<void>
  /** Becomes the location's main, or fills `conflict` / `error`. Needs internet: never starts unverified. */
  claim: (target: MainTarget) => Promise<void>
  /** Takes over from the current main, with the signed-in admin's password. */
  transfer: (password: string) => Promise<void>
  /** Is this device still the main? Being offline is never a reason to stop selling. */
  check: () => Promise<void>
  /** Stops being the main. True once the server freed the location (or it already belongs to another device). */
  leave: () => Promise<boolean>
  dismissConflict: () => void
  clearError: () => void
}

export function createMainStore({ service, meta }: MainStoreDeps) {
  // One at a time: a check that is still asking must not claim the location back after the person left it.
  let queue: Promise<unknown> = Promise.resolve()
  const inTurn = <T>(fn: () => Promise<T>): Promise<T> => {
    const run = queue.then(fn, fn)
    queue = run.catch(() => {})
    return run
  }

  const store = create<MainState>((set, get) => {
    const remember = async (target: MainTarget, deviceId: string) => {
      const claimed = { ...target, deviceId }
      await (await meta()).set(CLAIM_KEY, JSON.stringify(claimed))
      set({ claimed, conflict: null })
    }
    const take = (target: MainTarget, source: MainConflict['source'], ask: () => Promise<{ deviceId: string }>) =>
      inTurn(async () => {
        set({ busy: true, error: null })
        try {
          await remember(target, (await ask()).deviceId)
        } catch (err) {
          const error = toAppError(err)
          const main = conflictFrom(error)
          set(main ? { conflict: { main, target, source } } : { error: mainErrorKey(error) })
        } finally {
          set({ busy: false })
        }
      })

    return {
      hydrated: false,
      claimed: null,
      conflict: null,
      busy: false,
      error: null,

      async hydrate() {
        set({ claimed: parseClaimed(await (await meta()).get(CLAIM_KEY)), hydrated: true })
      },
      claim: (target) => take(target, 'setup', () => service.claim(target)),
      async transfer(password) {
        const { conflict } = get()
        if (conflict) await take(conflict.target, conflict.source, () => service.transfer(conflict.target, password))
      },
      check: () =>
        inTurn(async () => {
          const { claimed } = get()
          if (!claimed) return
          try {
            const status = await service.status(claimed.locationId)
            if (status.isMain) return set({ conflict: null })
            if (status.main) return set({ conflict: { main: status.main, target: claimed, source: 'startup' } })
            // Nobody is the main (it was released on the server): take it back.
            await remember(claimed, (await service.claim(claimed)).deviceId)
          } catch (err) {
            const main = conflictFrom(toAppError(err))
            if (main) set({ conflict: { main, target: claimed, source: 'startup' } })
          }
        }),
      leave: () =>
        inTurn(async () => {
          const { claimed, conflict } = get()
          set({ busy: true, error: null })
          try {
            // Replaced by another device: the location is already not ours, so there is nothing to free.
            if (claimed && conflict?.source !== 'startup') await service.release()
            await (await meta()).delete(CLAIM_KEY)
            set({ claimed: null, conflict: null })
            return true
          } catch (err) {
            set({ error: mainErrorKey(toAppError(err)) })
            return false
          } finally {
            set({ busy: false })
          }
        }),
      dismissConflict: () => set({ conflict: null, error: null }),
      clearError: () => set({ error: null })
    }
  })

  // Signing out does not free the location: only leave() does. The claim stays until then.
  registerResettableStore(() => store.setState({ conflict: null, busy: false, error: null }))
  return store
}
