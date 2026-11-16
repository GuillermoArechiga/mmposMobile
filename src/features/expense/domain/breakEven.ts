import type { BreakEven } from '../schemas.ts'

export type Tone = 'good' | 'warn' | 'bad' | 'neutral'
export type StatusKey = 'upcoming' | 'covered' | 'missed' | 'onTrack' | 'behind'

export type Tile = { key: 'sold' | 'needed' | 'result' | 'daily' | 'orders' | 'forecast'; amount?: number; positive?: boolean; count?: number }

export type Verdict =
  | { kind: 'noExpenses' }
  | { kind: 'noMargin' }
  | {
      kind: 'verdict'
      tone: Tone
      status: StatusKey
      /** i18n key under `breakEven.headline.` and its amount. */
      headline: { key: 'upcoming' | 'pastCovered' | 'covered' | 'pastMissed' | 'remaining'; amount: number }
      target: number
      /** Share of the target sold, capped at 100. */
      fill: number
      /** Where the month "should" be today (null for past months). */
      expected: number | null
      ahead: boolean
      past: boolean
      upcoming: boolean
      tiles: Tile[]
    }

/**
 * "Am I covering my costs?" as data (port of the web's BreakEvenPanel decisions): the verdict first (tone, status,
 * headline), how the month is paced, and which figures to show. Colour never carries the state alone: the status key
 * always has words.
 */
export function breakEvenVerdict(data: BreakEven | null): Verdict | null {
  if (!data) return null
  if (data.expensesTotal === 0) return { kind: 'noExpenses' }
  if (data.breakEvenRevenue === null) return { kind: 'noMargin' }

  const target = data.breakEvenRevenue
  const upcoming = data.daysElapsed === 0 && !data.isCurrentMonth && data.revenue === 0
  const past = !data.isCurrentMonth && !upcoming
  const fill = target > 0 ? Math.min(100, (data.revenue / target) * 100) : 100
  const expected = data.isCurrentMonth ? (data.daysElapsed / data.daysInMonth) * 100 : null
  const ahead = expected === null || fill >= expected
  const onTrack = data.reached || data.projectedRevenue >= target

  let tone: Tone
  let status: StatusKey
  let headline: { key: 'upcoming' | 'pastCovered' | 'covered' | 'pastMissed' | 'remaining'; amount: number }
  if (upcoming) {
    tone = 'neutral'
    status = 'upcoming'
    headline = { key: 'upcoming', amount: target }
  } else if (data.reached) {
    tone = 'good'
    status = 'covered'
    headline = { key: past ? 'pastCovered' : 'covered', amount: data.profitAfterExpenses }
  } else if (past) {
    tone = 'bad'
    status = 'missed'
    headline = { key: 'pastMissed', amount: data.remainingRevenue ?? 0 }
  } else {
    tone = onTrack ? 'good' : 'warn'
    status = onTrack ? 'onTrack' : 'behind'
    headline = { key: 'remaining', amount: data.remainingRevenue ?? 0 }
  }

  const tiles: Tile[] = []
  if (past) {
    tiles.push({ key: 'sold', amount: data.revenue }, { key: 'needed', amount: target }, { key: 'result', amount: data.profitAfterExpenses, positive: data.profitAfterExpenses >= 0 })
  } else if (!upcoming) {
    tiles.push({ key: 'sold', amount: data.revenue })
    if (!data.reached) {
      tiles.push({ key: 'daily', amount: data.requiredDailyRevenue ?? 0, positive: data.averageDailyRevenue >= (data.requiredDailyRevenue ?? 0) })
      if (data.ordersNeeded !== null) tiles.push({ key: 'orders', count: data.ordersNeeded })
    }
    tiles.push({ key: 'forecast', amount: data.projectedProfit, positive: data.projectedProfit >= 0 })
  }

  return { kind: 'verdict', tone, status, headline, target, fill, expected, ahead, past, upcoming, tiles }
}
