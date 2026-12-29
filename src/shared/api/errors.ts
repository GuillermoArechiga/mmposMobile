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
  | 'PIN_FOR_COMPUTER' // a LAN pairing PIN made for a till or display, typed on a phone
  | 'PIN_WRONG_KIND' // a PIN made for another kind of device (e.g. a kitchen PIN in the handheld POS)
  | 'STAFF_LOCKED' // handheld: nobody is unlocked (or the staff session expired) — show the PIN pad
  | 'STAFF_PIN_WRONG' // handheld: that staff PIN is not valid at this location
  | 'STAFF_PIN_LOCKED' // handheld: too many wrong staff PINs, wait a minute
  | 'STAFF_PIN_DEFAULT' // the PIN every administrator starts with, to be replaced before selling
  | 'STAFF_ROLE' // handheld: that person's role cannot sell
  | 'MAIN_TOO_OLD' // the main's app is older than this feature needs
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
  /** The rest of a refusal's body, when it says more than a message (e.g. which device is the main). Not validated. */
  data: unknown

  constructor(code: ErrorCode, detail: string | null = null, serverMessage: string | null = null, data: unknown = null) {
    super(`${code}${detail ? `: ${detail}` : ''}`)
    this.name = 'AppError'
    this.code = code
    this.detail = detail
    this.serverMessage = serverMessage
    this.data = data
  }

  /** Worth showing what we last had and retrying later. */
  get isConnectivity(): boolean {
    return this.code === 'NETWORK' || this.code === 'TIMEOUT'
  }
}

// The server's own words for "this session is over".
const SESSION_OVER = new Set(['Unauthorized', 'UNAUTHORIZED', 'INVALID_REFRESH_TOKEN', 'USER_DISABLED'])

/** Only these sign anyone out: a server that is down or in trouble says nothing about the session. */
export const endsSession = (error: AppError): boolean => error.code === 'SESSION_EXPIRED' || (error.serverMessage !== null && SESSION_OVER.has(error.serverMessage))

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
  PIN_FOR_COMPUTER: 'errors:pinForComputer',
  PIN_WRONG_KIND: 'errors:pinWrongKind',
  STAFF_LOCKED: 'errors:staffLocked',
  STAFF_PIN_WRONG: 'errors:staffPinWrong',
  STAFF_PIN_LOCKED: 'errors:staffPinLocked',
  STAFF_PIN_DEFAULT: 'errors:fromServer.pinIsDefault',
  STAFF_ROLE: 'errors:staffRole',
  MAIN_TOO_OLD: 'errors:mainTooOld',
  SERVER: 'errors:server',
  VALIDATION: 'errors:validation',
  CONTRACT: 'errors:contract',
  UNKNOWN: 'errors:unknown'
}

export const userMessageKey = (error: AppError): string => MESSAGE_KEYS[error.code]
