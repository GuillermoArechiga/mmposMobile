import { PHONE_PREFIXES } from '../../../shared/data/phonePrefixes.ts'

export type LoginMode = 'phone' | 'email'

/** The `identifier` the server expects: the email, or dial code + digits for a phone. */
export function buildIdentifier(input: { mode: LoginMode; email: string; prefix: string; phone: string }): string {
  if (input.mode === 'email') return input.email.trim()
  return `${input.prefix}${input.phone.replace(/\D/g, '')}`
}

export type LoginErrors = Partial<Record<'identifier' | 'password', string>>

/** Errors are `auth` i18n keys. */
export function validateLogin(input: { mode: LoginMode; email: string; phone: string; password: string }): LoginErrors {
  const errors: LoginErrors = {}
  if (input.mode === 'email') {
    if (!/^\S+@\S+\.\S+$/.test(input.email.trim())) errors.identifier = 'emailInvalid'
  } else if (input.phone.replace(/\D/g, '').length < 6) {
    errors.identifier = 'phoneInvalid'
  }
  if (!input.password) errors.password = 'passwordRequired'
  return errors
}

// Every code the backend's login can answer maps to a translated message; anything else is a generic failure
// (so a raw network/GraphQL error never leaks into the UI).
const LOGIN_ERROR_KEYS: Record<string, string> = {
  INVALID_CREDENTIALS: 'invalidCredentials',
  USER_DISABLED: 'userDisabled',
  ACCESS_DENIED: 'accessDenied',
  USER_NOT_ASSIGNED_TO_BUSINESS: 'notAssignedToBusiness'
}
export const loginErrorKey = (serverMessage: string | null): string =>
  (serverMessage && LOGIN_ERROR_KEYS[serverMessage]) || 'loginFailed'

const RESET_ERROR_KEYS: Record<string, string> = {
  INVALID_RESET_CODE: 'invalidResetCode',
  TOO_MANY_REQUESTS: 'tooManyRequests',
  PASSWORD_TOO_SHORT: 'passwordTooShort'
}
export const resetErrorKey = (serverMessage: string | null): string =>
  (serverMessage && RESET_ERROR_KEYS[serverMessage]) || 'resetRequestFailed'

export const MIN_PASSWORD_LENGTH = 8

/** Which language a phone prefix implies (the web switches the login page to it). */
export const languageForPrefix = (prefix: string): 'es' | 'en' | null =>
  PHONE_PREFIXES.find((p) => p.value === prefix)?.lang ?? null
