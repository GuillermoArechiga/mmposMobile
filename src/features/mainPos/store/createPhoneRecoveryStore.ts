import { create } from 'zustand'
import { z } from 'zod'
import { registerResettableStore } from '../../../shared/store/resettable.ts'

/** Deleted with the claim when this device stops being the main (createMainStore). */
export const PHONE_RECOVERY_KEY = 'main.phoneRecovery'

const ownerSchema = z.object({ id: z.string(), name: z.string() })
/** The administrator whose face or fingerprint on this phone may replace their PIN. */
export type PhoneRecoveryOwner = z.infer<typeof ownerSchema>

type Meta = { get: (key: string) => Promise<string | null>; set: (key: string, value: string) => Promise<void>; delete: (key: string) => Promise<void> }

export type PhoneRecoveryState = {
  owner: PhoneRecoveryOwner | null
  hydrate: () => Promise<void>
  /** One administrator at a time: turning it on for another replaces the one before. Null turns it off. */
  setOwner: (owner: PhoneRecoveryOwner | null) => Promise<void>
}

function parse(stored: string | null): PhoneRecoveryOwner | null {
  if (!stored) return null
  try {
    return ownerSchema.safeParse(JSON.parse(stored)).data ?? null
  } catch {
    return null
  }
}

/** "Recover my PIN with Face ID or fingerprint": off until an administrator turns it on, and only on this device. */
export function createPhoneRecoveryStore(meta: () => Promise<Meta>) {
  const store = create<PhoneRecoveryState>((set) => ({
    owner: null,
    async hydrate() {
      set({ owner: parse(await (await meta()).get(PHONE_RECOVERY_KEY)) })
    },
    async setOwner(owner) {
      const store = await meta()
      if (owner) await store.set(PHONE_RECOVERY_KEY, JSON.stringify(owner))
      else await store.delete(PHONE_RECOVERY_KEY)
      set({ owner })
    }
  }))
  // Signing out keeps what is saved, which is read again: only leaving the location deletes it.
  registerResettableStore(() => store.setState({ owner: null }))
  return store
}
