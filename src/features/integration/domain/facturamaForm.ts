/** The phone only edits the expedition place: the digital seal (CSD) is uploaded on the web or the computer. Returns a `facturama` i18n key. */
export function expeditionPlaceError(value: string): string | null {
  if (!value.trim()) return 'errors.expeditionPlaceRequired'
  return /^\d{5}$/.test(value.trim()) ? null : 'errors.zipCodeInvalid'
}
