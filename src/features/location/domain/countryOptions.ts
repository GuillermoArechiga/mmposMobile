import { PHONE_PREFIXES } from '../../../shared/data/phonePrefixes.ts'
import { regionNamer } from '../../../shared/format/countryNames.ts'

const plain = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()

/** The desktop stores the country as free text, so "Mexico" and "México" are the same choice as "MX". */
export function countryCode(value: string): string {
  const text = plain(value)
  if (!text) return ''
  const namers = [regionNamer('es'), regionNamer('en')]
  const found = PHONE_PREFIXES.find(({ iso }) => plain(iso) === text || namers.some((name) => plain(name(iso)) === text))
  return found?.iso ?? value
}

/** The countries mmPOS works in, by name; a stored value that is none of them stays selectable. */
export function countryOptions(locale: string, value: string): { value: string; label: string }[] {
  const name = regionNamer(locale)
  const options = PHONE_PREFIXES.map(({ iso }) => ({ value: iso as string, label: name(iso) })).sort((a, b) => a.label.localeCompare(b.label, locale))
  const code = countryCode(value)
  return code && !options.some((o) => o.value === code) ? [{ value: code, label: code }, ...options] : options
}
