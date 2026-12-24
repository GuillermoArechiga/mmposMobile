// COPY of mmPosApp/src/shared/currencies.js (npm run engine). Do not edit here.
// Every currency a business can work in. `locale` is how that country writes
// money, so an amount reads the same whatever language the app is in; a currency
// shared by several countries gives one per app language.
// To add one: add a line here and to the same list in the server, web and phone.
export const CURRENCIES = [
  // USA and Canada
  { code: 'USD', locale: 'en-US' },
  { code: 'CAD', locale: 'en-CA' },
  // Latin America
  { code: 'MXN', locale: 'es-MX' },
  { code: 'BRL', locale: 'pt-BR' },
  { code: 'COP', locale: 'es-CO' },
  { code: 'PEN', locale: 'es-PE' },
  { code: 'ARS', locale: 'es-AR' },
  { code: 'CLP', locale: 'es-CL' },
  { code: 'GTQ', locale: 'es-GT' },
  { code: 'HNL', locale: 'es-HN' },
  { code: 'NIO', locale: 'es-NI' },
  { code: 'CRC', locale: 'es-CR' },
  { code: 'PAB', locale: 'es-PA' },
  { code: 'DOP', locale: 'es-DO' },
  { code: 'BOB', locale: 'es-BO' },
  { code: 'PYG', locale: 'es-PY' },
  { code: 'UYU', locale: 'es-UY' },
  { code: 'VES', locale: 'es-VE' },
  // Europe
  { code: 'EUR', locale: { es: 'es-ES', en: 'en-IE' } },
  { code: 'GBP', locale: 'en-GB' },
  { code: 'CHF', locale: 'de-CH' },
  { code: 'SEK', locale: 'sv-SE' },
  { code: 'NOK', locale: 'nb-NO' },
  { code: 'DKK', locale: 'da-DK' },
  { code: 'PLN', locale: 'pl-PL' },
  { code: 'CZK', locale: 'cs-CZ' },
  { code: 'HUF', locale: 'hu-HU' },
  { code: 'RON', locale: 'ro-RO' }
]

export const DEFAULT_CURRENCY = 'USD'
export const CURRENCY_CODES = CURRENCIES.map((currency) => currency.code)
export const isCurrency = (code) => CURRENCY_CODES.includes(code)

export function currencyLocale(code, language = 'en') {
  const lang = language === 'es' ? 'es' : 'en'
  const locale = CURRENCIES.find((currency) => currency.code === code)?.locale
  if (!locale) return lang === 'es' ? 'es-MX' : 'en-US'
  return typeof locale === 'string' ? locale : locale[lang]
}

const formatter = (code, language, options) =>
  new Intl.NumberFormat(currencyLocale(code, language), {
    style: 'currency',
    currency: code,
    ...options
  })

export const formatMoney = (value, code = DEFAULT_CURRENCY, language = 'en') =>
  formatter(code, language).format(Number(value ?? 0))

/** "$", "€", "S/": for the prefix of an amount field. */
export const currencySymbol = (code = DEFAULT_CURRENCY, language = 'en') =>
  formatter(code, language)
    .formatToParts(0)
    .find((part) => part.type === 'currency')?.value ?? code

/** Chart axis ticks: "$950", "$1.2k". */
export function formatMoneyCompact(value, code = DEFAULT_CURRENCY, language = 'en') {
  const short = value >= 1000 ? `${(value / 1000).toFixed(1)}k` : String(value)
  return `${currencySymbol(code, language)}${short}`
}
