export const PRESETS = ['today', 'yesterday', '7d', '30d', 'thisMonth', 'lastMonth', 'year', 'custom'] as const
export type Preset = (typeof PRESETS)[number]
export const ROW_LIMITS = [8, 12, 20, 30] as const

export type GroupBy = 'day' | 'month'
/** `groupBy` is chosen on a main POS, as on the desktop; elsewhere the period decides. */
export type ReportFilters = { preset: Preset; startDate: string; endDate: string; limit: number; groupBy?: GroupBy }

/** Reports open on today: the day the business is actually looking at. */
export const defaultFilters: ReportFilters = { preset: 'today', startDate: '', endDate: '', limit: 12 }

export const mainFilters: ReportFilters = { ...defaultFilters, groupBy: 'day' }

export const isSingleDay = ({ preset }: Pick<ReportFilters, 'preset'>): boolean => preset === 'today' || preset === 'yesterday'

/** A custom range needs both days before anything can be asked. */
export const isReady = (f: ReportFilters): boolean => f.preset !== 'custom' || Boolean(f.startDate && f.endDate)

/** What the server's range filter takes (time zone matters: "today" is the business's today). */
export function buildRangeInput(f: ReportFilters, locationId: string | null, timezone: string) {
  return {
    preset: f.preset,
    timezone,
    locationId: locationId ?? undefined,
    ...(f.groupBy ? { groupBy: f.groupBy } : {}),
    ...(f.preset === 'custom' ? { startDate: f.startDate, endDate: f.endDate } : {})
  }
}

/** Keeps a custom range ordered whichever bound moves. */
export function patchFilters(current: ReportFilters, patch: Partial<ReportFilters>): ReportFilters {
  const next = { ...current, ...patch }
  if (next.preset === 'custom' && next.startDate && next.endDate && next.endDate < next.startDate) {
    if ('startDate' in patch) next.endDate = next.startDate
    else next.startDate = next.endDate
  }
  return next
}

/** "Nov 1, 2026 – Nov 16, 2026" from the server's range (its end day is exclusive); one day reads as one date. Empty when unknown. */
export function rangeLabel(range: { startDate: string | null; endDate: string | null }, format: (d: Date) => string): string {
  if (!range.startDate || !range.endDate) return ''
  // Appending T00:00:00 makes YYYY-MM-DD parse as local midnight, not UTC midnight.
  const start = new Date(`${range.startDate.slice(0, 10)}T00:00:00`)
  const end = new Date(`${range.endDate.slice(0, 10)}T00:00:00`)
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return ''
  end.setDate(end.getDate() - 1)
  const from = format(start)
  const to = format(end)
  return from === to ? from : `${from} – ${to}`
}

/** The busiest hours first (only hours with orders). */
export function topHours<T extends { netSales: number; orderCount?: number }>(rows: readonly T[], count = 8): T[] {
  return [...rows].filter((r) => r.netSales > 0 || (r.orderCount ?? 0) > 0).sort((a, b) => b.netSales - a.netSales).slice(0, count)
}

/** Axis label for a trend bucket: "09" → "09:00", "2026-11" → "Nov 2026", "2026-11-16" → "Nov 16". */
export function bucketLabel(bucket: string, lang: 'es' | 'en'): string {
  if (!bucket) return ''
  if (/^\d{2}$/.test(bucket)) return `${bucket}:00`
  const locale = lang === 'es' ? 'es-MX' : 'en-US'
  if (/^\d{4}-\d{2}$/.test(bucket)) {
    const [y, m] = bucket.split('-')
    return new Date(Number(y), Number(m) - 1, 1).toLocaleDateString(locale, { month: 'short', year: 'numeric' })
  }
  const d = new Date(`${bucket}T00:00:00`)
  return Number.isNaN(d.getTime()) ? bucket : d.toLocaleDateString(locale, { month: 'short', day: 'numeric' })
}

/** Rank badge tone for the podium (1st, 2nd, 3rd) in ranked lists. */
export const isPodium = (index: number): boolean => index < 3

/** The sales a main POS downloads when it becomes one. The same number as the engine's HISTORY_DAYS (adminAnswers.test.ts). */
export const MAIN_HISTORY_DAYS = 90
