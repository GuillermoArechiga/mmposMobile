/** Country names in the app language ("México" / "Mexico"); the ISO code where Intl has no names. */
export function regionNamer(locale: string): (iso: string) => string {
  try {
    const names = new Intl.DisplayNames([locale], { type: 'region' })
    return (iso) => names.of(iso) ?? iso
  } catch {
    return (iso) => iso
  }
}
