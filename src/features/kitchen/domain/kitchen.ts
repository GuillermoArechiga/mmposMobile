// The rules of the kitchen board, same as the desktop's kitchen display (mmPosApp renderer
// display/pages/SecondaryKitchenDisplay.jsx): three columns (to start, being prepared, ready), oldest first, and a
// colour that warns as an order waits. Pure: tested with node --test.
import type { KitchenOrder, KitchenStation } from '../schemas.ts'

export type KitchenColumn = 'PENDING' | 'IN_PROGRESS' | 'READY'
export const KITCHEN_COLUMNS: readonly KitchenColumn[] = ['PENDING', 'IN_PROGRESS', 'READY']

/** What can be done with an order. The first three take it to the next column (the last, to the customer). */
export type KitchenStep = 'start' | 'ready' | 'deliver' | 'undo'
export const NEXT_STEP: Record<KitchenColumn, KitchenStep> = { PENDING: 'start', IN_PROGRESS: 'ready', READY: 'deliver' }

export type ItemMove = { step: KitchenStep; label: 'start' | 'ready' | 'deliver' | 'undo' }

/**
 * What a tap on one product does: the same as the card's button, but only that product, all of it (four beers are one
 * tap). One already done, in a card that is not, goes back. The desktop's `itemTap`.
 */
export function itemMove(item: { stage: string }, column: KitchenColumn): ItemMove {
  if (item.stage === 'PENDING') return { step: 'start', label: 'start' }
  if (item.stage === 'IN_PROGRESS') return { step: 'ready', label: 'ready' }
  return column === 'READY' ? { step: 'deliver', label: 'deliver' } : { step: 'undo', label: 'undo' }
}

/** Several of a product can also come out one at a time ("one of the four tacos"). */
export const comesInParts = (item: { stage: string; quantity: number; soldByWeight: boolean }): boolean => item.stage === 'IN_PROGRESS' && !item.soldByWeight && item.quantity > 1

/** What is left to do on a card, apart from what is already done (nothing is "done" once the whole card is ready). */
export function splitItems<T extends { stage: string }>(items: readonly T[], column: KitchenColumn): { left: T[]; done: T[] } {
  if (column === 'READY') return { left: [...items], done: [] }
  return { left: items.filter((i) => i.stage !== 'READY'), done: items.filter((i) => i.stage === 'READY') }
}

/** What the card's button says: it moves everything left, and says so when that is more than one product. */
export function cardButton(column: KitchenColumn, left: number): 'start' | 'ready' | 'allReady' | 'deliver' | 'allDelivered' {
  if (column === 'PENDING') return 'start'
  if (column === 'IN_PROGRESS') return left > 1 ? 'allReady' : 'ready'
  return left > 1 ? 'allDelivered' : 'deliver'
}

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

export type KitchenBoard = Record<KitchenColumn, KitchenOrder[]>

const byOldest = (a: KitchenOrder, b: KitchenOrder) => (a.createdAt ?? '').localeCompare(b.createdAt ?? '')

/** The orders of each column, the one that has waited longest first. Anything not in the kitchen's flow is ignored. */
export function splitBoard(orders: readonly KitchenOrder[]): KitchenBoard {
  const of = (column: KitchenColumn) => orders.filter((o) => o.status === column).sort(byOldest)
  return { PENDING: of('PENDING'), IN_PROGRESS: of('IN_PROGRESS'), READY: of('READY') }
}

/** The short reference printed on the ticket: the first 8 characters of the id, upper case. */
export const shortId = (id: string): string => id.slice(0, 8).toUpperCase()

/** The main stores a taken-out ingredient as `NO` (older builds said `REMOVE`); `EXTRA` and `NORMAL` are additions. */
export const isRemoval = (action: string): boolean => action === 'NO' || action === 'REMOVE'

/** A line's modifier as the kitchen reads it: "+ Extra queso", "✕ Sin cebolla". */
export const modifierText = (modifier: { action: string; name: string }): string => `${isRemoval(modifier.action) ? '✕' : '+'} ${modifier.name}`

/**
 * How much to prepare: "2×", or for a product sold by weight "350 g" and "1.25 kg" (its quantity comes in kilos).
 * The same words as the desktop's (mmPosApp shared/kitchenQuantity.js).
 */
export function quantityText(quantity: number, soldByWeight = false): string {
  if (!soldByWeight) return `${Number(quantity.toFixed(2))}×`
  const grams = Math.round(quantity * 1000)
  return grams < 1000 ? `${grams} g` : `${Number((grams / 1000).toFixed(3))} kg`
}

/** Characters of the widest quantity of an order, so every product name of its card starts at the same place. */
export const quantityWidth = (items: readonly { quantity: number; soldByWeight: boolean }[]): number => Math.max(2, ...items.map((i) => quantityText(i.quantity, i.soldByWeight).length))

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

// ── Who has it ───────────────────────────────────────────────────────────────

/** Up to two initials for the avatar of whoever has the order ("Luis Pérez" → "LP"). */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  const letters = [words[0]?.[0], words.length > 1 ? words[words.length - 1]?.[0] : undefined].filter(Boolean).join('')
  return (letters || '?').toUpperCase()
}
