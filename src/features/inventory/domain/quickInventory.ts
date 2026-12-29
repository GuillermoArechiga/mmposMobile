import { countDelta } from './stock.ts'
import type { RestockEntry } from './restock.ts'
import { formatKgAs, toKg, typedNumber, type WeightUnit } from './weightUnits.ts'

export type QuickMode = 'add' | 'adjust'

/** One valid save: `amount` is what was typed in stock units (added, or the new total), `current` the count shown. */
export type QuickSaveInput = { entry: RestockEntry; mode: QuickMode; amount: number; current: number | null; cost: number | null; reason: string | null; confirmation?: Confirmation }

/** One press of "save" and its retries: the same id adds the stock once, and once it is in only the cost is left. */
export type Confirmation = { requestId: string; stockSaved: boolean }

/**
 * The product a scanned code names. A scanned code is an exact value, not a typed guess, but the server search is a
 * "contains" match on the item AND its variations, so one variation's barcode can bring every sibling back too.
 * Matching the code exactly against each entry's own barcode / SKU finds the one that was scanned however many
 * siblings rode along; with no exact match, a lone result still wins; otherwise the person picks (null).
 */
export function resolveScannedEntry(code: string, entries: readonly RestockEntry[]): RestockEntry | null {
  const exact = entries.filter((e) => e.barcode === code || e.sku === code)
  if (exact.length === 1) return exact[0]
  if (entries.length === 1) return entries[0]
  return null
}

/**
 * The hint of the empty amount field: "adjust" shows the current count, "add" nothing. It is never typed in for them:
 * digits added to a filled-in 19 turned a count of 15 into 1915. Stock is stored in kg, so a weighed item shows it in the chosen unit
 * (never the raw kilogram figure under a "g" toggle, which would be 1000x off).
 */
export function startingAmount(mode: QuickMode, current: number | null, weight: boolean, unit: WeightUnit): string {
  if (mode !== 'adjust' || current === null) return ''
  return weight ? formatKgAs(current, unit) : String(current)
}

/** What was typed, in the unit stock is kept in (kg for weighed items). NaN when it is empty or not a number. */
export function quickAmount(raw: string, weight: boolean, unit: WeightUnit): number {
  if (raw.trim() === '') return Number.NaN
  return weight ? toKg(raw, unit) : typedNumber(raw)
}

/** A new cost to apply after saving: empty, not a number or negative means "leave the cost alone" (null). */
export function parseCost(raw: string): number | null {
  if (raw.trim() === '') return null
  const n = typedNumber(raw)
  return Number.isFinite(n) && n >= 0 ? n : null
}

export type QuickPlan =
  | { kind: 'restock'; quantity: number }
  | { kind: 'adjust'; quantity: number }
  | { kind: 'init'; quantity: number }
  | { kind: 'none' }
  | { kind: 'invalid' }

/**
 * What saving does. "Add" is a restock of the amount. "Adjust" sets the new TOTAL: a tracked product gets an
 * ADJUSTMENT of the difference (a movement in the history, like the Adjust sheet), a product not yet tracked at this
 * location starts a row with the count, and a count equal to the current stock changes nothing.
 */
export function planQuickSave(input: { mode: QuickMode; amount: number; current: number | null }): QuickPlan {
  const { mode, amount, current } = input
  if (!Number.isFinite(amount)) return { kind: 'invalid' }
  if (mode === 'add') return amount > 0 ? { kind: 'restock', quantity: amount } : { kind: 'invalid' }
  if (amount < 0) return { kind: 'invalid' }
  if (current === null) return { kind: 'init', quantity: amount }
  const delta = countDelta(amount, current)
  return delta === null ? { kind: 'invalid' } : delta === 0 ? { kind: 'none' } : { kind: 'adjust', quantity: delta }
}

/** The change a save would cause, for the preview under the field (null when there is nothing to preview). */
export function previewDelta(input: { mode: QuickMode; amount: number; current: number | null }): number | null {
  const plan = planQuickSave(input)
  if (plan.kind === 'restock' || plan.kind === 'adjust') return plan.quantity
  if (plan.kind === 'init') return plan.quantity === 0 ? null : plan.quantity
  return null
}
