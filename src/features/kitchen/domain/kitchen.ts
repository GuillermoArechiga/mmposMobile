// The rules of the kitchen board, same as the desktop's kitchen display (mmPosApp renderer
// display/pages/SecondaryKitchenDisplay.jsx): two columns (new orders, orders being prepared), oldest first, and a
// colour that warns as an order waits. Pure: tested with node --test.
import type { KitchenOrder } from '../schemas.ts'

export type KitchenColumn = 'PENDING' | 'IN_PROGRESS'
export const KITCHEN_COLUMNS: readonly KitchenColumn[] = ['PENDING', 'IN_PROGRESS']

/** How urgent an order is by how long it has waited: ok < 10 min, late 10–19, overdue 20 or more (the desktop's). */
export type Urgency = 'ok' | 'late' | 'overdue'
export const LATE_AFTER_MINUTES = 10
export const OVERDUE_AFTER_MINUTES = 20

/** Whole minutes since `createdAt` (0 when the date is missing or unusable, or in the future). */
export function minutesOpen(createdAt: string | null | undefined, now: number): number {
  if (!createdAt) return 0
  const start = new Date(createdAt).getTime()
  if (Number.isNaN(start)) return 0
  return Math.max(0, Math.floor((now - start) / 60000))
}

export function urgencyFor(minutes: number): Urgency {
  if (minutes >= OVERDUE_AFTER_MINUTES) return 'overdue'
  if (minutes >= LATE_AFTER_MINUTES) return 'late'
  return 'ok'
}

export type KitchenBoard = { pending: KitchenOrder[]; inProgress: KitchenOrder[] }

const byOldest = (a: KitchenOrder, b: KitchenOrder) => (a.createdAt ?? '').localeCompare(b.createdAt ?? '')

/** The orders of each column, the one that has waited longest first. Anything not in the kitchen's flow is ignored. */
export function splitBoard(orders: readonly KitchenOrder[]): KitchenBoard {
  return {
    pending: orders.filter((o) => o.status === 'PENDING').sort(byOldest),
    inProgress: orders.filter((o) => o.status === 'IN_PROGRESS').sort(byOldest)
  }
}

/** The short reference printed on the ticket: the first 8 characters of the id, upper case. */
export const shortId = (id: string): string => id.slice(0, 8).toUpperCase()

/** A line's modifier as the kitchen reads it: "+ Extra queso", "✕ Sin cebolla". */
export const modifierText = (modifier: { action: string; name: string }): string => `${modifier.action === 'REMOVE' ? '✕' : '+'} ${modifier.name}`

/** Quantities are whole most of the time ("2×"), but a weighed line can be fractional ("0.5×"). */
export const quantityText = (quantity: number): string => `${Number.isInteger(quantity) ? quantity : Number(quantity.toFixed(2))}×`
