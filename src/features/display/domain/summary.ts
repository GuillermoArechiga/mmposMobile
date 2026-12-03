// The POS summary screen, same figures as the desktop's SecondaryPosDisplay: the open shift, how many orders are
// active and their running total, a pill per status, and the orders oldest first. Pure: tested with node --test.
import type { ActiveOrder } from '../../pos/schemas.ts'

/** Statuses in the order they are listed. */
export const SUMMARY_STATUSES = ['PENDING', 'IN_PROGRESS', 'SERVED', 'BILLING'] as const
export type SummaryStatus = (typeof SUMMARY_STATUSES)[number]

export type StatusCount = { status: SummaryStatus; count: number }

/** Orders per status (only statuses that have some), in the fixed order; unknown statuses are not counted. */
export function statusCounts(orders: readonly Pick<ActiveOrder, 'status'>[]): StatusCount[] {
  return SUMMARY_STATUSES.map((status) => ({ status, count: orders.filter((o) => o.status === status).length })).filter((entry) => entry.count > 0)
}

/** What the open orders add up to right now. */
export const runningTotal = (orders: readonly Pick<ActiveOrder, 'total'>[]): number => Math.round(orders.reduce((sum, o) => sum + (Number.isFinite(o.total) ? o.total : 0), 0) * 100) / 100

/** "CASH,CARD" (how a sale was paid, as the main sends it) → the method codes. */
export const methodCodes = (methods: string | null | undefined): string[] => (methods ?? '').split(',').filter(Boolean)

/** A retail main reports its sales: those are what its summary is about, since a sale is paid on the spot. */
export const showsSales = (state: { posType?: string | null; sales?: unknown }): boolean => state.posType?.toUpperCase() === 'RETAIL' && Boolean(state.sales)

/** The orders that waited longest first (the main sends them in its own order). */
export function oldestFirst<T extends Pick<ActiveOrder, 'createdAt'>>(orders: readonly T[]): T[] {
  return [...orders].sort((a, b) => (a.createdAt ?? '').localeCompare(b.createdAt ?? ''))
}
