// Pure helpers for the Today dashboard (port of mmPosWeb dashboard/today/todayModel.js): turn the three hourly
// series into what the pace chart and the "vs yesterday" comparisons need.

export type HourRow = { hour: number; label: string; orderCount: number; netSales: number }
export type Pace = { currentHour: number; today: HourRow[]; yesterday: HourRow[]; lastWeek: HourRow[] }
export type PaceRow = { label: string; hour: number; today: number | null; yesterday: number | null; lastWeek: number | null }

const sum = (rows: readonly HourRow[], hour: number, key: 'netSales' | 'orderCount'): number =>
  rows.reduce((acc, r) => (r.hour <= hour ? acc + Number(r[key] ?? 0) : acc), 0)

/** Totals through `hour` (inclusive) so an unfinished day is compared with the same stretch of the reference day. */
export const throughHour = (rows: readonly HourRow[], hour: number) => ({
  sales: sum(rows, hour, 'netSales'),
  orders: sum(rows, hour, 'orderCount')
})

/** Percent change vs a reference; null when there is nothing to compare with (reference 0). */
export const changePct = (current: number, reference: number): number | null =>
  reference > 0 ? ((current - reference) / reference) * 100 : null

const DEFAULT_WINDOW: [number, number] = [8, 22]

/** Hours worth drawing: from just before the first sale to just after the last (or now), not 24 mostly empty hours. */
export function hourWindow(pace: Pace): [number, number] {
  const withSales = [pace.today, pace.yesterday, pace.lastWeek].flatMap((rows) => rows.filter((r) => r.netSales > 0).map((r) => r.hour))
  if (withSales.length === 0) return DEFAULT_WINDOW
  return [Math.max(0, Math.min(...withSales) - 1), Math.min(23, Math.max(pace.currentHour, ...withSales) + 1)]
}

/** One row per hour with the running total of each day. Today stops at the current hour so the line ends where the day is. */
export function buildPaceRows(pace: Pace): PaceRow[] {
  const [from, to] = hourWindow(pace)
  const run = (rows: readonly HourRow[], limit: number): (number | null)[] => {
    let acc = 0
    return rows.map((r) => {
      acc += Number(r.netSales ?? 0)
      return r.hour <= limit ? Math.round(acc * 100) / 100 : null
    })
  }
  const today = run(pace.today, pace.currentHour)
  const yesterday = run(pace.yesterday, 23)
  const lastWeek = run(pace.lastWeek, 23)

  const rows: PaceRow[] = []
  for (let h = from; h <= to; h++) {
    rows.push({ hour: h, label: `${String(h).padStart(2, '0')}:00`, today: today[h] ?? null, yesterday: yesterday[h] ?? null, lastWeek: lastWeek[h] ?? null })
  }
  return rows
}

export const peakHour = (rows: readonly HourRow[]): HourRow | null =>
  rows.reduce<HourRow | null>((best, r) => (r.netSales > (best?.netSales ?? 0) ? r : best), null)

/** Share of the month's break-even the day's sales cover, and which tone to show it in. */
export function goalProgress(soldBeforeTax: number, target: number): { pct: number; reached: boolean; tone: 'success' | 'warning' | 'error' } {
  const pct = target > 0 ? Math.min(100, (soldBeforeTax / target) * 100) : 0
  const reached = target > 0 && soldBeforeTax >= target
  return { pct, reached, tone: reached ? 'success' : pct >= 50 ? 'warning' : 'error' }
}
