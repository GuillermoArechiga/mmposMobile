import type { Tone } from '../../../shared/ui/tone.ts'

export type AdjustKind = 'restock' | 'waste' | 'correct'
export const ADJUST_KINDS: readonly AdjustKind[] = ['restock', 'waste', 'correct']

/** The `type` the main device's inventory:adjust expects for each kind of change. */
export const MOVEMENT_TYPE: Record<AdjustKind, 'RESTOCK' | 'WASTE' | 'ADJUSTMENT'> = {
  restock: 'RESTOCK',
  waste: 'WASTE',
  correct: 'ADJUSTMENT'
}

/** "12,5" and "12.5" both mean twelve and a half; anything else is not a quantity. */
export function parseQuantity(text: string): number | null {
  const cleaned = String(text ?? '')
    .trim()
    .replace(',', '.')
  if (!/^-?\d+(\.\d+)?$/.test(cleaned)) return null
  const value = Number(cleaned)
  return Number.isFinite(value) ? value : null
}

export type AdjustResult =
  | { ok: true; delta: number; resulting: number }
  | { ok: false; reason: 'invalid' | 'zero' }

/**
 * Turns what the manager typed into the SIGNED quantity to send. Restock adds,
 * waste removes, "correct to count" sets stock to the counted number (so the
 * movement is the difference). Stock can go negative, like the POS allows
 * (inventory sync contract: the quantity is derived, never clamped).
 */
export function computeAdjustment(kind: AdjustKind, typed: string, current: number): AdjustResult {
  const value = parseQuantity(typed)
  if (value === null) return { ok: false, reason: 'invalid' }

  let delta: number
  if (kind === 'restock') {
    if (value <= 0) return { ok: false, reason: 'invalid' }
    delta = value
  } else if (kind === 'waste') {
    if (value <= 0) return { ok: false, reason: 'invalid' }
    delta = -value
  } else {
    if (value < 0) return { ok: false, reason: 'invalid' }
    delta = round3(value - current)
  }
  if (delta === 0) return { ok: false, reason: 'zero' }
  return { ok: true, delta, resulting: round3(current + delta) }
}

export const isLowStock = (row: { quantity: number; minStock: number | null }): boolean =>
  row.minStock !== null && row.quantity <= row.minStock

export function stockTone(row: { quantity: number; minStock: number | null }): Tone {
  if (row.quantity <= 0) return 'error'
  return isLowStock(row) ? 'warning' : 'neutral'
}

export const stockRowName = (row: { itemName: string; variationName: string | null }): string =>
  row.variationName ? `${row.itemName} · ${row.variationName}` : row.itemName

const round3 = (n: number): number => Math.round(n * 1000) / 1000
