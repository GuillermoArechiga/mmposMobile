import type { Tone } from '../../../shared/ui/tone.ts'
import type { SyncProblem } from './syncProblem.ts'

/**
 * How this device stands with the server, as one colour. ok: the server is up to date. waiting: it will catch up by
 * itself. attention: someone has to do something (sign in, pay, update, call support).
 */
export type CloudState = 'ok' | 'waiting' | 'attention'

export function cloudState(input: { signedOut: boolean; problem: SyncProblem | null; blocked: number; lastSyncAt: number | null }): CloudState {
  if (input.signedOut || input.blocked > 0) return 'attention'
  if (input.problem === 'signIn' || input.problem === 'subscription' || input.problem === 'update') return 'attention'
  return input.problem || input.lastSyncAt === null ? 'waiting' : 'ok'
}

export const CLOUD_TONE: Record<CloudState, Tone> = { ok: 'success', waiting: 'warning', attention: 'error' }
