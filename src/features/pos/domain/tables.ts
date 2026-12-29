// The floor (tables screen) of the restaurant POS: each table with the order on it and its status, the counts per
// status, and the status / area filter. Pure: tested with node --test. Mirrors the desktop's table cards
// (mmPosApp renderer pos/restaurant/tableCardInfo.js), so a table reads the same on the till and on the phone.
import { orderForTable, tableStatus, type TableStatus } from './orderRules.ts'

/** Statuses in the order they are listed, counted and offered as filters. */
export const TABLE_STATUSES: readonly TableStatus[] = ['FREE', 'OCCUPIED', 'HOLD', 'BILLING']

/**
 * How long an order has been open: "<1 min", "12 min", "1 h 05 min", "3 h", "2 d". Null when the date is missing or
 * unusable, so a card shows nothing instead of "NaN".
 */
export function elapsedLabel(from: string | null | undefined, now: number): string | null {
  if (!from) return null
  const start = new Date(from).getTime()
  if (Number.isNaN(start)) return null
  const minutes = Math.max(0, Math.floor((now - start) / 60000))
  if (minutes < 1) return '<1 min'
  if (minutes < 60) return `${minutes} min`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) {
    const rest = minutes % 60
    return rest ? `${hours} h ${String(rest).padStart(2, '0')} min` : `${hours} h`
  }
  return `${Math.floor(hours / 24)} d`
}

type TableLike = { id: string; isActive: boolean; areaName: string | null }
type ActiveOrderLike = {
  id: string
  tableId: string | null
  status: string
  createdAt: string | null
}

export type FloorTable<T extends TableLike, O extends ActiveOrderLike> = {
  table: T
  order: O | null
  status: TableStatus
}

/** The active tables, each with its newest open order and the status that order gives it. */
export function buildFloor<T extends TableLike, O extends ActiveOrderLike>(tables: readonly T[], orders: readonly O[]): FloorTable<T, O>[] {
  return tables
    .filter((table) => table.isActive)
    .map((table) => {
      const order = orderForTable(orders, table.id)
      return { table, order, status: tableStatus(order) }
    })
}

export function countByStatus<T extends TableLike, O extends ActiveOrderLike>(floor: readonly FloorTable<T, O>[]): Record<TableStatus, number> {
  const counts: Record<TableStatus, number> = {
    FREE: 0,
    OCCUPIED: 0,
    HOLD: 0,
    BILLING: 0
  }
  for (const entry of floor) counts[entry.status]++
  return counts
}

/** Of each area ("" = none), how many tables are taken and how many it has. */
export function busyByArea<T extends TableLike, O extends ActiveOrderLike>(floor: readonly FloorTable<T, O>[]): Record<string, { taken: number; total: number }> {
  const areas: Record<string, { taken: number; total: number }> = {}
  for (const { table, status } of floor) {
    const area = (areas[table.areaName ?? ''] ??= { taken: 0, total: 0 })
    area.total++
    if (status !== 'FREE') area.taken++
  }
  return areas
}

/** Tables in the chosen area (null = every area) and status (null = every status). */
export function filterFloor<T extends TableLike, O extends ActiveOrderLike>(floor: readonly FloorTable<T, O>[], filter: { area: string | null; status: TableStatus | null }): FloorTable<T, O>[] {
  return floor.filter((entry) => (filter.area === null || (entry.table.areaName ?? '') === filter.area) && (filter.status === null || entry.status === filter.status))
}

/**
 * The area to show: the one the waiter chose, or the first one when none was chosen yet or the chosen one is gone.
 * There is no "all areas" view: the floor is always one area at a time. Null only when there are no tables at all.
 */
export function pickArea(areas: readonly string[], chosen: string | null): string | null {
  return chosen !== null && areas.includes(chosen) ? chosen : (areas[0] ?? null)
}

/** The area names that have tables, alphabetical ("" = tables without an area, shown last). */
export function areasOf<T extends TableLike, O extends ActiveOrderLike>(floor: readonly FloorTable<T, O>[]): string[] {
  const names = [...new Set(floor.map((entry) => entry.table.areaName ?? ''))]
  return names.sort((a, b) => (a === '' ? 1 : b === '' ? -1 : a.localeCompare(b)))
}
