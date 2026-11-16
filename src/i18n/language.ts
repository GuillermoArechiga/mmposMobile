export const LANGUAGES = [
  { code: 'es', nativeName: 'Español' },
  { code: 'en', nativeName: 'English' }
] as const

/** The web's language list (order and flags as in mmPosWeb LanguageSwitcher). */
export const LANGUAGE_OPTIONS = [
  { code: 'en', label: 'English', flag: 'US' },
  { code: 'es', label: 'Español', flag: 'MX' }
] as const

export type LanguageCode = (typeof LANGUAGES)[number]['code']
export const FALLBACK_LANGUAGE: LanguageCode = 'es'

const ALIASES: Record<string, LanguageCode> = {
  es: 'es',
  esp: 'es',
  spanish: 'es',
  espanol: 'es',
  'español': 'es',
  en: 'en',
  eng: 'en',
  english: 'en'
}

/** "es-MX", "EN_us", "Spanish"… → 'es' | 'en', or null when unknown. */
export function normalizeLanguage(value: string | null | undefined): LanguageCode | null {
  const text = String(value ?? '')
    .trim()
    .toLowerCase()
    .replace('_', '-')
  if (!text) return null
  return ALIASES[text] ?? ALIASES[text.split('-')[0]] ?? null
}

/**
 * Which language the app speaks. An explicit choice made on this device always
 * wins; otherwise the business's language (set once signed in, like the web
 * and the POS), then the phone's language, then Spanish.
 */
export function resolveLanguage(input: {
  choice?: string | null
  business?: string | null
  device?: string | null
}): LanguageCode {
  return (
    normalizeLanguage(input.choice) ??
    normalizeLanguage(input.business) ??
    normalizeLanguage(input.device) ??
    FALLBACK_LANGUAGE
  )
}
