/**
 * One error type for everything that can go wrong talking to the main device.
 * Screens never show raw server messages: they show `userMessageKey(error)` from
 * the `errors` i18n namespace; `detail` stays in logs.
 */
export type ErrorCode =
  | 'NOT_LINKED' // no main device configured on this phone
  | 'NETWORK' // main unreachable (off, other Wi-Fi...)
  | 'TIMEOUT'
  | 'UNLINKED' // the main no longer recognizes this device (it was unlinked there)
  | 'SESSION_EXPIRED' // the cloud session can no longer be refreshed: sign in again
  | 'MAIN_SUPERSEDED' // that main was replaced by another one for the location
  | 'FORBIDDEN' // this device's role may not call that channel
  | 'INVALID_PIN'
  | 'SERVER' // unexpected answer from the main
  | 'VALIDATION' // the main rejected the request (carries its message)
  | 'CONTRACT' // the answer did not match what this app expects
  | 'UNKNOWN'

export class AppError extends Error {
  code: ErrorCode
  /** Technical detail for logs / support. Never shown to the user. */
  detail: string | null
  /** The server's own message / error code for VALIDATION errors (e.g. INVALID_CREDENTIALS). */
  serverMessage: string | null

  constructor(code: ErrorCode, detail: string | null = null, serverMessage: string | null = null) {
    super(`${code}${detail ? `: ${detail}` : ''}`)
    this.name = 'AppError'
    this.code = code
    this.detail = detail
    this.serverMessage = serverMessage
  }

  /** Worth showing what we last had and retrying later. */
  get isConnectivity(): boolean {
    return this.code === 'NETWORK' || this.code === 'TIMEOUT'
  }
}

export const isAppError = (value: unknown): value is AppError => value instanceof AppError

export function toAppError(value: unknown): AppError {
  if (isAppError(value)) return value
  return new AppError('UNKNOWN', value instanceof Error ? value.message : String(value))
}

const MESSAGE_KEYS: Record<ErrorCode, string> = {
  NOT_LINKED: 'errors:notLinked',
  NETWORK: 'errors:network',
  TIMEOUT: 'errors:timeout',
  UNLINKED: 'errors:unlinked',
  SESSION_EXPIRED: 'errors:sessionExpired',
  MAIN_SUPERSEDED: 'errors:mainSuperseded',
  FORBIDDEN: 'errors:forbidden',
  INVALID_PIN: 'errors:invalidPin',
  SERVER: 'errors:server',
  VALIDATION: 'errors:validation',
  CONTRACT: 'errors:contract',
  UNKNOWN: 'errors:unknown'
}

export const userMessageKey = (error: AppError): string => MESSAGE_KEYS[error.code]
