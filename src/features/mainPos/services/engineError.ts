import { toAppError } from '../../../shared/api/errors.ts'
import { SyncServerUnavailableError } from '../../../engine/platform/restClient.js'

/** A failed request the way the desktop's restClient reports it: the server's code as the message, and its status. */
export function engineError(err: unknown): Error & { status?: number } {
  const error = toAppError(err)
  const status = error.code === 'SESSION_EXPIRED' ? 401 : Number(/^HTTP (\d{3})$/.exec(error.detail ?? '')?.[1]) || undefined
  // A proxy answering for a server that is restarting is the same as not reaching it.
  const restarting = error.serverMessage === null && [502, 503, 504].includes(status ?? 0)
  if (error.isConnectivity || restarting) return new SyncServerUnavailableError(error.detail ?? undefined)
  return Object.assign(new Error(error.serverMessage ?? error.code), { status })
}
