import type { Order, ShiftGroup } from '../schemas.ts'

export const STATUSES = ['ALL', 'PENDING', 'IN_PROGRESS', 'SERVED', 'BILLING', 'PAID', 'COMPLETED', 'CANCELED'] as const
export type StatusFilter = (typeof STATUSES)[number]

/** Local calendar day (YYYY-MM-DD), `offsetDays` from `now`. */
export function localDay(offsetDays = 0, now: Date = new Date()): string {
  const d = new Date(now)
  d.setDate(d.getDate() + offsetDays)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export const DATE_PRESETS = ['all', 'today', 'yesterday', 'custom'] as const
export type DatePreset = (typeof DATE_PRESETS)[number]
export type DateRange = { startDate: string; endDate: string }

export const EMPTY_RANGE: DateRange = { startDate: '', endDate: '' }

/** Which preset a range corresponds to (a custom range is anything else). */
export function presetOf(range: DateRange, now: Date = new Date()): DatePreset {
  if (!range.startDate) return 'all'
  const end = range.endDate || range.startDate
  if (range.startDate === localDay(0, now) && end === range.startDate) return 'today'
  if (range.startDate === localDay(-1, now) && end === range.startDate) return 'yesterday'
  return 'custom'
}

export function rangeForPreset(preset: DatePreset, current: DateRange, now: Date = new Date()): DateRange {
  if (preset === 'all') return EMPTY_RANGE
  if (preset === 'today') return { startDate: localDay(0, now), endDate: localDay(0, now) }
  if (preset === 'yesterday') return { startDate: localDay(-1, now), endDate: localDay(-1, now) }
  return current.startDate ? current : { startDate: localDay(0, now), endDate: localDay(0, now) }
}

/** Sets one bound of a range, keeping it ordered so "to" never ends up before "from". */
export function withBound(range: DateRange, key: 'startDate' | 'endDate', value: string): DateRange {
  if (!value) return range
  const next = { ...range, [key]: value }
  if (key === 'startDate' && !next.endDate) next.endDate = value
  if (key === 'endDate' && !next.startDate) next.startDate = value
  if (next.endDate < next.startDate) {
    if (key === 'startDate') next.endDate = value
    else next.startDate = value
  }
  return next
}

/**
 * Canceling is only possible while the order's shift is still open; once it is closed it is final.
 * Admins may void any non-canceled order in an open shift, paid ones included.
 */
export function cancelable(order: Pick<Order, 'status'>, shift: { status: string } | null): boolean {
  if (order.status === 'CANCELED') return false
  return shift ? shift.status === 'OPEN' : order.status !== 'PAID' && order.status !== 'COMPLETED'
}

export type VisibleGroup = ShiftGroup & { visible: Order[] }

/** Presentation-only filters (search by id or table, status); groups left empty disappear. */
export function filterGroups(groups: readonly ShiftGroup[], input: { search: string; status: StatusFilter }): VisibleGroup[] {
  const q = input.search.trim().toLowerCase()
  return groups
    .map((group) => ({
      ...group,
      visible: group.orders.filter((o) => {
        if (input.status !== 'ALL' && o.status !== input.status) return false
        if (!q) return true
        return o.id.toLowerCase().includes(q) || (o.restaurantTable?.name ?? '').toLowerCase().includes(q)
      })
    }))
    .filter((g) => g.visible.length > 0)
}

/** How many orders each status chip would show, for the current search (the chips' counts). */
export function statusCounts(groups: readonly ShiftGroup[], search: string): Record<StatusFilter, number> {
  const counts = Object.fromEntries(STATUSES.map((s) => [s, 0])) as Record<StatusFilter, number>
  for (const group of filterGroups(groups, { search, status: 'ALL' })) {
    for (const o of group.visible) {
      counts.ALL += 1
      if (o.status in counts) counts[o.status as StatusFilter] += 1
    }
  }
  return counts
}

/** The short id people read out loud (first eight characters, with a leading hash). */
export const shortId = (id: string): string => `#${id.slice(0, 8)}`
