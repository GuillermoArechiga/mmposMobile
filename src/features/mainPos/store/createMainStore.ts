import { create } from 'zustand'
import { toAppError } from '../../../shared/api/errors.ts'
import { registerResettableStore } from '../../../shared/store/resettable.ts'
import { conflictFrom, mainErrorKey, parseClaimed, type ClaimedMain, type MainErrorKey, type MainTarget, type PosType } from '../domain/mainClaim.ts'
import type { MainInfo } from '../schemas.ts'
import { PHONE_RECOVERY_KEY } from './createPhoneRecoveryStore.ts'

const CLAIM_KEY = 'main.claim'

export type MainStoreDeps = {
  service: {
    status: (target: MainTarget) => Promise<{ isMain: boolean; main?: MainInfo | null }>
    claim: (target: MainTarget) => Promise<{ deviceId: string }>
    transfer: (target: MainTarget, password: string) => Promise<{ deviceId: string }>
    release: (target: MainTarget) => Promise<unknown>
  }
  /** The location's data on this device (createMainDataStore). */
  data: { unsent: (claimed: ClaimedMain) => Promise<number | null>; wipe: (claimed: ClaimedMain) => Promise<void> }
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
  /** How many changes leaving would lose, when that is what stopped it (error 'unsent'). */
  unsent: number
  hydrate: () => Promise<void>
  /** Becomes the location's main, or fills `conflict` / `error`. Needs internet: never starts unverified. */
  claim: (target: MainTarget) => Promise<void>
  /** Sells another way at the same location. Needs no internet: the server learns it with the next sync. */
  setPosType: (posType: PosType) => Promise<void>
  /** Takes over from the current main, with the signed-in admin's password. */
  transfer: (password: string) => Promise<void>
  /** Is this device still the main? Being offline is never a reason to stop selling. */
  check: () => Promise<void>
  /**
   * Stops being the main and removes the location's data from this device. Refused while there are sales the server
   * does not have (error 'unsent', or 'unreadable' when that cannot be known) unless the person chose to `discard`
   * them. An open shift does not stop it (the person is told first): it stays open on the server and comes back with the
   * next sign-in. True once the location is free, or already belongs to another device.
   * `force` is the way out when none of that can be done: nothing is sent, and a location that could not be freed is
   * taken over later with an administrator's password.
   */
  leave: (options?: { discard?: boolean; force?: boolean }) => Promise<boolean>
  /** Is this the signed-in administrator's password? Null when it is, or why not. Needs internet. */
  confirmPassword: (password: string) => Promise<MainErrorKey | null>
  dismissConflict: () => void
  clearError: () => void
}

export function createMainStore({ service, meta, data }: MainStoreDeps) {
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
      unsent: 0,

      async hydrate() {
        set({ claimed: parseClaimed(await (await meta()).get(CLAIM_KEY)), hydrated: true })
      },
      claim: (target) => take(target, 'setup', () => service.claim(target)),
      setPosType: (posType) =>
        inTurn(async () => {
          const { claimed } = get()
          if (!claimed || claimed.posType === posType) return
          const changed = { ...claimed, posType }
          await (await meta()).set(CLAIM_KEY, JSON.stringify(changed))
          set({ claimed: changed })
        }),
      async transfer(password) {
        const { conflict } = get()
        if (conflict) await take(conflict.target, conflict.source, () => service.transfer(conflict.target, password))
      },
      check: () =>
        inTurn(async () => {
          const { claimed } = get()
          if (!claimed) return
          try {
            const status = await service.status(claimed)
            if (status.isMain) return set({ conflict: null })
            if (status.main) return set({ conflict: { main: status.main, target: claimed, source: 'startup' } })
            // Nobody is the main (it was released on the server): take it back.
            await remember(claimed, (await service.claim(claimed)).deviceId)
          } catch (err) {
            const main = conflictFrom(toAppError(err))
            if (main) set({ conflict: { main, target: claimed, source: 'startup' } })
          }
        }),
      leave: ({ discard = false, force = false } = {}) =>
        inTurn(async () => {
          const { claimed, conflict } = get()
          set({ busy: true, error: null })
          try {
            if (claimed && !discard && !force) {
              const unsent = await data.unsent(claimed)
              if (unsent !== 0) {
                set(unsent === null ? { error: 'unreadable' } : { error: 'unsent', unsent })
                return false
              }
            }
            // Replaced by another device: the location is already not ours, so there is nothing to free.
            if (claimed && conflict?.source !== 'startup') {
              await service.release(claimed).catch((err) => {
                if (!force) throw err
              })
            }
            if (claimed) await data.wipe(claimed)
            const saved = await meta()
            await saved.delete(CLAIM_KEY)
            await saved.delete(PHONE_RECOVERY_KEY)
            set({ claimed: null, conflict: null })
            return true
          } catch (err) {
            set({ error: mainErrorKey(toAppError(err)) })
            return false
          } finally {
            set({ busy: false })
          }
        }),
      confirmPassword: (password) =>
        inTurn(async () => {
          const { claimed } = get()
          if (!claimed) return 'failed'
          set({ busy: true })
          try {
            // The server only checks a password when making a device the main. This one already is, so nothing changes;
            // asked first because, if it had been replaced, that would take the location back.
            const status = await service.status(claimed)
            if (!status.isMain) {
              if (status.main) set({ conflict: { main: status.main, target: claimed, source: 'startup' } })
              return 'failed'
            }
            await service.transfer(claimed, password)
            return null
          } catch (err) {
            return mainErrorKey(toAppError(err))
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
