/** The PIN and the card of someone's form (the desktop's UserAdd and UserEdit). */

/** What can be typed in the PIN's field: up to 4 digits. */
export const cleanPin = (text: string): string => text.replace(/\D/g, '').slice(0, 4)
export const isPin = (pin: string): boolean => /^\d{4}$/.test(pin)

/** What the engine answers about each field, to say it under it. */
export const PIN_ERRORS: readonly string[] = ['pinAlreadyAssigned', 'PIN_NOT_ALLOWED', 'PIN must be exactly 4 digits']
export const RFID_ERRORS: readonly string[] = ['rfidAlreadyAssigned', 'RFID code is required']
