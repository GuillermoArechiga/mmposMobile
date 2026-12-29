/** Pure formatting helpers: every one takes the language/currency explicitly. */
import { currencyLocale } from './currencies.ts'

export type Lang = 'es' | 'en'

export const localeFor = (lang: Lang): string => (lang === 'es' ? 'es-MX' : 'en-US')

const TRUE_MINUS = '−'

export function formatMoney(value: number | null | undefined, lang: Lang, currency = 'USD'): string {
  const n = Number(value ?? 0)
  const safe = Number.isFinite(n) ? n : 0
  const text = new Intl.NumberFormat(currencyLocale(currency, lang), { style: 'currency', currency }).format(Math.abs(safe))
  // Design rule: money with 2 decimals and a true minus sign.
  return safe < 0 ? `${TRUE_MINUS}${text}` : text
}

/** Headline amounts without cents (cents are noise on a big number). */
export function formatMoneyWhole(value: number | null | undefined, lang: Lang, currency = 'USD'): string {
  const n = Number(value ?? 0)
  const safe = Number.isFinite(n) ? n : 0
  const text = new Intl.NumberFormat(currencyLocale(currency, lang), { style: 'currency', currency, maximumFractionDigits: 0 }).format(Math.abs(safe))
  return safe < 0 ? `${TRUE_MINUS}${text}` : text
}

/** Chart axis ticks: 950 → "$950", 1,200 → "$1.2k", 12,000 → "$12k". */
export function formatMoneyCompact(value: number, lang: Lang, currency = 'USD'): string {
  const abs = Math.abs(value)
  if (abs < 1000) return formatMoneyWhole(value, lang, currency)
  const compact = new Intl.NumberFormat(currencyLocale(currency, lang), { notation: 'compact', maximumFractionDigits: abs >= 10000 ? 0 : 1 }).format(abs)
  const symbol = formatMoneyWhole(0, lang, currency).replace(/[\d.,\s]/g, '')
  return `${value < 0 ? TRUE_MINUS : ''}${symbol}${compact}`
}

export function formatNumber(value: number | null | undefined, lang: Lang, maxDecimals = 2): string {
  const n = Number(value ?? 0)
  return new Intl.NumberFormat(localeFor(lang), { maximumFractionDigits: maxDecimals }).format(
    Number.isFinite(n) ? n : 0
  )
}

export function formatPercent(value: number | null | undefined, lang: Lang, maxDecimals = 1): string {
  const n = Number(value ?? 0)
  return `${formatNumber(Number.isFinite(n) ? n : 0, lang, maxDecimals)}%`
}

const toDate = (value: string | number | Date | null | undefined): Date | null => {
  if (value == null || value === '') return null
  // The API sends some timestamps as epoch milliseconds in a string ("1731772800000").
  const asNumber = typeof value === 'string' && /^\d{10,}$/.test(value) ? Number(value) : value
  const date = value instanceof Date ? value : new Date(asNumber)
  return Number.isNaN(date.getTime()) ? null : date
}

export function formatDate(value: string | number | Date | null | undefined, lang: Lang): string {
  const date = toDate(value)
  if (!date) return '—'
  return new Intl.DateTimeFormat(localeFor(lang), { day: '2-digit', month: 'short', year: 'numeric' }).format(date)
}

/** "Saturday" (a date or an ISO day like "2026-11-09"). */
export function formatWeekday(value: string | number | Date | null | undefined, lang: Lang): string {
  const date = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? toDate(`${value}T12:00:00`) : toDate(value)
  if (!date) return ''
  return new Intl.DateTimeFormat(localeFor(lang), { weekday: 'long' }).format(date)
}

/** "Saturday, November 14". */
export function formatLongDate(value: string | number | Date | null | undefined, lang: Lang): string {
  const date = toDate(value)
  if (!date) return ''
  return new Intl.DateTimeFormat(localeFor(lang), { weekday: 'long', day: 'numeric', month: 'long' }).format(date)
}

export function formatTime(value: string | number | Date | null | undefined, lang: Lang): string {
  const date = toDate(value)
  if (!date) return '—'
  return new Intl.DateTimeFormat(localeFor(lang), { hour: '2-digit', minute: '2-digit' }).format(date)
}

export function formatDateTime(value: string | number | Date | null | undefined, lang: Lang): string {
  const date = toDate(value)
  if (!date) return '—'
  return `${formatDate(date, lang)}, ${formatTime(date, lang)}`
}

/** "+12.5%" / "−3%" with an explicit sign, for comparisons against a previous period. */
export function formatSignedPercent(value: number | null | undefined, lang: Lang): string {
  const n = Number(value ?? 0)
  const safe = Number.isFinite(n) ? n : 0
  const text = formatNumber(Math.abs(safe), lang, 1)
  return `${safe < 0 ? TRUE_MINUS : '+'}${text}%`
}
