import { isValidPin, normalizeMainUrl } from '../../../shared/lan/mainUrl.ts'

export type LinkFormInput = { address: string; pin: string; deviceName: string }
export type LinkFormErrors = Partial<Record<keyof LinkFormInput, string>>

export const MAX_DEVICE_NAME = 40

/** Digits only, at most 6 — what the PIN field keeps while typing. */
export const sanitizePin = (text: string): string => String(text ?? '').replace(/\D/g, '').slice(0, 6)

/** i18n keys (namespace `link`) for whatever is wrong; empty object = ready to link. */
export function validateLinkForm(input: LinkFormInput): LinkFormErrors {
  const errors: LinkFormErrors = {}
  if (!normalizeMainUrl(input.address)) errors.address = 'invalidAddress'
  if (!isValidPin(input.pin)) errors.pin = 'invalidPinFormat'
  if (!input.deviceName.trim()) errors.deviceName = 'invalidDeviceName'
  return errors
}

export const defaultDeviceName = (platform: string): string => (platform === 'ios' ? 'iPhone' : 'Android')
