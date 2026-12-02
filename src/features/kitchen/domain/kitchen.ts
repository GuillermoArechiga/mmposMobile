// The rules of the kitchen board, same as the desktop's kitchen display (mmPosApp renderer
// display/pages/SecondaryKitchenDisplay.jsx): two columns (new orders, orders being prepared), oldest first, and a
// colour that warns as an order waits. Pure: tested with node --test.
import type { KitchenOrder, KitchenStation } from '../schemas.ts'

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

/** How long an order has waited, for a glance: "<1 min", "12 min", "1 h 05 min". */
export function waitLabel(minutes: number): string {
  const m = Math.max(0, Math.floor(Number.isFinite(minutes) ? minutes : 0))
  if (m < 1) return '<1 min'
  if (m < 60) return `${m} min`
  const rest = m % 60
  return rest === 0 ? `${Math.floor(m / 60)} h` : `${Math.floor(m / 60)} h ${String(rest).padStart(2, '0')} min`
}

/** The longest any of these orders has waited (0 for none): the number the kitchen watches. */
export const longestWait = (orders: readonly Pick<KitchenOrder, 'createdAt'>[], now: number): number => orders.reduce((max, o) => Math.max(max, minutesOpen(o.createdAt, now)), 0)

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

/** The main stores a taken-out ingredient as `NO` (older builds said `REMOVE`); `EXTRA` and `NORMAL` are additions. */
export const isRemoval = (action: string): boolean => action === 'NO' || action === 'REMOVE'

/** A line's modifier as the kitchen reads it: "+ Extra queso", "✕ Sin cebolla". */
export const modifierText = (modifier: { action: string; name: string }): string => `${isRemoval(modifier.action) ? '✕' : '+'} ${modifier.name}`

/** Quantities are whole most of the time ("2×"), but a weighed line can be fractional ("0.5×"). */
export const quantityText = (quantity: number): string => `${Number.isInteger(quantity) ? quantity : Number(quantity.toFixed(2))}×`

// ── Stations ─────────────────────────────────────────────────────────────────
// A kitchen can be one place or several (Cocina 1, Cocina 2, Barra). A display shows one station, or the whole kitchen.

/** The stored choice that means "the whole kitchen, every station". */
export const ALL_STATIONS = '*'

export type StationChoice =
  /** The main has no stations: one kitchen, nothing to choose. */
  | { kind: 'single' }
  /** Stations exist and this display has not chosen (or its station was deleted): ask. */
  | { kind: 'choose' }
  /** The whole kitchen. */
  | { kind: 'all' }
  | { kind: 'station'; station: KitchenStation }

/** What this display shows, from the main's stations and what the device remembers. */
export function resolveStation(stations: readonly KitchenStation[], stored: string | null): StationChoice {
  if (stations.length === 0) return { kind: 'single' }
  if (stored === ALL_STATIONS) return { kind: 'all' }
  const station = stored ? stations.find((s) => s.id === stored) : undefined
  return station ? { kind: 'station', station } : { kind: 'choose' }
}

/** The station id the main filters by (null = the whole kitchen). */
export const stationIdOf = (choice: StationChoice): string | null => (choice.kind === 'station' ? choice.station.id : null)

/** The query string of the board request. */
export const boardPath = (stationId: string | null): string => (stationId ? `/display/kitchen?station=${encodeURIComponent(stationId)}` : '/display/kitchen')

// ── Taking an order ──────────────────────────────────────────────────────────

/** The text key for why the main refused to let someone take or release an order. */
export function assignErrorKey(error: string | null | undefined): string {
  switch (error) {
    case 'INVALID_PIN':
      return 'assign.errors.invalidPin'
    case 'PIN_LOCKED':
      return 'assign.errors.pinLocked'
    case 'ROLE_NOT_ALLOWED':
      return 'assign.errors.roleNotAllowed'
    case 'ALREADY_ASSIGNED':
      return 'assign.errors.alreadyAssigned'
    case 'NOT_YOURS':
      return 'assign.errors.notYours'
    case 'ORDER_NOT_IN_KITCHEN':
      return 'assign.errors.gone'
    default:
      return 'assign.errors.generic'
  }
}

/** Up to two initials for the avatar of whoever has the order ("Luis Pérez" → "LP"). */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  const letters = [words[0]?.[0], words.length > 1 ? words[words.length - 1]?.[0] : undefined].filter(Boolean).join('')
  return (letters || '?').toUpperCase()
}
