import { defaultWeightUnit, formatKgAs, toKg, typedNumber, type WeightUnit } from './weightUnits.ts'

export type StockLike = { quantity: number; minStock: number | null }
export type StatusFilter = 'all' | 'low' | 'out'

export const isOutOfStock = (e: StockLike): boolean => e.quantity <= 0
export const isLowStock = (e: StockLike): boolean => !isOutOfStock(e) && e.minStock !== null && e.quantity <= e.minStock

export type StockStatus = 'out' | 'low' | 'ok'
export const stockStatus = (e: StockLike): StockStatus => (isOutOfStock(e) ? 'out' : isLowStock(e) ? 'low' : 'ok')

/** The products at or below their minimum, the emptiest first, as the desktop's `getLowStock`. */
export const lowStockItems = <T extends StockLike & { itemActive: boolean }>(stock: readonly T[]): T[] =>
  stock.filter((e) => e.itemActive && e.minStock !== null && e.quantity <= e.minStock).sort((a, b) => a.quantity - b.quantity)

type Filterable = StockLike & { itemName: string; variationName: string | null; locationId: string | null; sku?: string | null; barcode?: string | null }

/**
 * The stock list's filters: a search by name, variation or code (case-insensitive) and the Low / Out toggle. With "all locations" the same
 * product appears once per location, so those rows are kept together and sorted by product, variation, location.
 */
export function filterStock<T extends Filterable>(
  stock: readonly T[],
  input: { search: string; status: StatusFilter; locationName?: (id: string | null) => string }
): (T & { locationName?: string })[] {
  type Row = T & { locationName?: string }
  const q = input.search.trim().toLowerCase()
  const rows: Row[] = stock
    .filter((e) => {
      if (q && ![e.itemName, e.variationName, e.sku, e.barcode].some((text) => text?.toLowerCase().includes(q))) return false
      if (input.status === 'low') return isLowStock(e)
      if (input.status === 'out') return isOutOfStock(e)
      return true
    })
    .map((e): Row => (input.locationName ? { ...e, locationName: input.locationName(e.locationId) } : { ...e }))
  if (input.locationName) {
    rows.sort(
      (a, b) =>
        a.itemName.localeCompare(b.itemName) ||
        (a.variationName ?? '').localeCompare(b.variationName ?? '') ||
        (a.locationName ?? '').localeCompare(b.locationName ?? '')
    )
  }
  return rows
}

export const countLow = (stock: readonly StockLike[]): number => stock.filter(isLowStock).length
export const countOut = (stock: readonly StockLike[]): number => stock.filter(isOutOfStock).length

/** What was typed into a quantity field, in kilograms for weighed items (NaN when it is not a valid count). */
export function parseCount(text: string, weight: boolean, unit: WeightUnit): number {
  if (text.trim() === '') return Number.NaN
  const kg = weight ? toKg(text, unit) : typedNumber(text)
  return Number.isFinite(kg) && kg >= 0 ? kg : Number.NaN
}

/** Change needed to go from `current` to the counted quantity (rounded like the web: five decimals). */
export function countDelta(counted: number, current: number): number | null {
  if (!Number.isFinite(counted)) return null
  return Math.round((counted - Number(current ?? 0)) * 100000) / 100000
}

/** "+2", "−1.5", or "+250 g" for weighed items. */
export function formatDelta(delta: number, weight: boolean, unit: WeightUnit): string {
  const text = weight ? `${formatKgAs(Math.abs(delta), unit)} ${unit}` : String(Math.abs(delta))
  return `${delta > 0 ? '+' : '−'}${text}`
}

/** Thresholds as typed → numbers to save (kilograms for weighed items, null when empty). */
export function parseThreshold(text: string, weight: boolean, unit: WeightUnit): number | null {
  if (text.trim() === '') return null
  return weight ? toKg(text, unit) : typedNumber(text)
}

/**
 * A stock quantity as people read it: weighed products in g below 1 kg and in kg above (stock is stored in kg, and
 * "0.25" with no unit reads as a quarter of a piece), anything else as a plain count (unit null).
 */
export function stockAmount(quantity: number, weight: boolean): { amount: number; unit: WeightUnit | null } {
  if (!weight) return { amount: quantity, unit: null }
  const unit = defaultWeightUnit(Math.abs(quantity))
  return { amount: unit === 'g' ? Math.round(quantity * 1000 * 100) / 100 : quantity, unit }
}

/** How many rows each status tile shows (all / low / out). */
export function statusCounts(stock: readonly StockLike[]): Record<StatusFilter, number> {
  return { all: stock.length, low: countLow(stock), out: countOut(stock) }
}
