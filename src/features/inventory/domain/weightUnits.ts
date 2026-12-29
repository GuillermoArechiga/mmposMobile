// Sold-by-weight stock is always stored in kilograms, but typing "0.25" for 250 g invites off-by-a-thousand
// mistakes. These let a quantity field accept either unit while the value that gets saved is always kg.
// Port of mmPosWeb app/inventory/utils/weightUnits.js.

export type WeightUnit = 'kg' | 'g'

/** What was typed, as a number: some keyboards only have a decimal comma. NaN when it is not one. */
export const typedNumber = (raw: string | number): number => (typeof raw === 'number' ? raw : raw.trim() === '' ? Number.NaN : Number(raw.trim().replace(',', '.')))

export function toKg(raw: string | number, unit: WeightUnit): number {
  const n = typedNumber(raw)
  if (!Number.isFinite(n)) return Number.NaN
  return unit === 'g' ? n / 1000 : n
}

export function formatKgAs(kg: number | null | undefined, unit: WeightUnit): string {
  const n = Number(kg ?? 0)
  if (!Number.isFinite(n)) return ''
  if (unit === 'g') return String(Math.round(n * 1000 * 100) / 100)
  return String(Math.round(n * 1000) / 1000)
}

/** Small (< 1 kg) items read more naturally in grams, larger ones in kilograms. Only the initial default. */
export function defaultWeightUnit(kg: number | null | undefined): WeightUnit {
  const n = Number(kg ?? 0)
  return n > 0 && n < 1 ? 'g' : 'kg'
}
