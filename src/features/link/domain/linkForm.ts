export const MAX_DEVICE_NAME = 40

/** Digits only, at most 6 — what the PIN field keeps while typing. */
export const sanitizePin = (text: string): string => String(text ?? '').replace(/\D/g, '').slice(0, 6)

export const defaultDeviceName = (platform: string): string => (platform === 'ios' ? 'iPhone' : 'Android')
