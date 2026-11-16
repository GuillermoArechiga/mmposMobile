/** Pure formatting helpers: every one takes the language/currency explicitly. */
export type Lang = 'es' | 'en'

export const localeFor = (lang: Lang): string => (lang === 'es' ? 'es-MX' : 'en-US')

const TRUE_MINUS = '−'

export function formatMoney(value: number | null | undefined, lang: Lang, currency = 'USD'): string {
  const n = Number(value ?? 0)
  const safe = Number.isFinite(n) ? n : 0
  const text = new Intl.NumberFormat(localeFor(lang), { style: 'currency', currency }).format(Math.abs(safe))
  // Design rule: money with 2 decimals and a true minus sign.
  return safe < 0 ? `${TRUE_MINUS}${text}` : text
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
  const date = value instanceof Date ? value : new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

export function formatDate(value: string | number | Date | null | undefined, lang: Lang): string {
  const date = toDate(value)
  if (!date) return '—'
  return new Intl.DateTimeFormat(localeFor(lang), { day: '2-digit', month: 'short', year: 'numeric' }).format(date)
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
