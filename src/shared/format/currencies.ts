/**
 * Every currency a business can work in. `locale` is how that country writes money, so an amount reads the same
 * whatever language the app is in; a currency shared by several countries gives one per app language.
 * Names are listed here because the phone cannot translate them itself.
 * To add one: add a line here and to the same list in the server, app and web.
 */
type Language = 'es' | 'en'
type Currency = { code: string; locale: string | Record<Language, string>; en: string; es: string }

export const CURRENCIES: readonly Currency[] = [
  // USA and Canada
  { code: 'USD', locale: 'en-US', en: 'US Dollar', es: 'Dólar estadounidense' },
  { code: 'CAD', locale: 'en-CA', en: 'Canadian Dollar', es: 'Dólar canadiense' },
  // Latin America
  { code: 'MXN', locale: 'es-MX', en: 'Mexican Peso', es: 'Peso mexicano' },
  { code: 'BRL', locale: 'pt-BR', en: 'Brazilian Real', es: 'Real brasileño' },
  { code: 'COP', locale: 'es-CO', en: 'Colombian Peso', es: 'Peso colombiano' },
  { code: 'PEN', locale: 'es-PE', en: 'Peruvian Sol', es: 'Sol peruano' },
  { code: 'ARS', locale: 'es-AR', en: 'Argentine Peso', es: 'Peso argentino' },
  { code: 'CLP', locale: 'es-CL', en: 'Chilean Peso', es: 'Peso chileno' },
  { code: 'GTQ', locale: 'es-GT', en: 'Guatemalan Quetzal', es: 'Quetzal guatemalteco' },
  { code: 'HNL', locale: 'es-HN', en: 'Honduran Lempira', es: 'Lempira hondureño' },
  { code: 'NIO', locale: 'es-NI', en: 'Nicaraguan Córdoba', es: 'Córdoba nicaragüense' },
  { code: 'CRC', locale: 'es-CR', en: 'Costa Rican Colón', es: 'Colón costarricense' },
  { code: 'PAB', locale: 'es-PA', en: 'Panamanian Balboa', es: 'Balboa panameño' },
  { code: 'DOP', locale: 'es-DO', en: 'Dominican Peso', es: 'Peso dominicano' },
  { code: 'BOB', locale: 'es-BO', en: 'Bolivian Boliviano', es: 'Boliviano' },
  { code: 'PYG', locale: 'es-PY', en: 'Paraguayan Guaraní', es: 'Guaraní paraguayo' },
  { code: 'UYU', locale: 'es-UY', en: 'Uruguayan Peso', es: 'Peso uruguayo' },
  { code: 'VES', locale: 'es-VE', en: 'Venezuelan Bolívar', es: 'Bolívar venezolano' },
  // Europe
  { code: 'EUR', locale: { es: 'es-ES', en: 'en-IE' }, en: 'Euro', es: 'Euro' },
  { code: 'GBP', locale: 'en-GB', en: 'British Pound', es: 'Libra esterlina' },
  { code: 'CHF', locale: 'de-CH', en: 'Swiss Franc', es: 'Franco suizo' },
  { code: 'SEK', locale: 'sv-SE', en: 'Swedish Krona', es: 'Corona sueca' },
  { code: 'NOK', locale: 'nb-NO', en: 'Norwegian Krone', es: 'Corona noruega' },
  { code: 'DKK', locale: 'da-DK', en: 'Danish Krone', es: 'Corona danesa' },
  { code: 'PLN', locale: 'pl-PL', en: 'Polish Złoty', es: 'Esloti polaco' },
  { code: 'CZK', locale: 'cs-CZ', en: 'Czech Koruna', es: 'Corona checa' },
  { code: 'HUF', locale: 'hu-HU', en: 'Hungarian Forint', es: 'Forinto húngaro' },
  { code: 'RON', locale: 'ro-RO', en: 'Romanian Leu', es: 'Leu rumano' }
]

export const isCurrency = (code: string): boolean => CURRENCIES.some((currency) => currency.code === code)

export function currencyLocale(code: string, lang: Language): string {
  const locale = CURRENCIES.find((currency) => currency.code === code)?.locale
  if (!locale) return lang === 'es' ? 'es-MX' : 'en-US'
  return typeof locale === 'string' ? locale : locale[lang]
}

/** "MXN — Peso mexicano" choices for a picker. */
export const currencyOptions = (lang: Language): { value: string; label: string }[] =>
  CURRENCIES.map((currency) => ({ value: currency.code, label: `${currency.code} — ${currency[lang]}` }))
