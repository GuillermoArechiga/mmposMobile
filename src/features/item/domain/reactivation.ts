/**
 * What stops an off product from being turned on: while it was off, another product may have been given the same name,
 * SKU or barcode. The user changes the repeated data first. A value left as it was only has to be free among products
 * that are on; a new value has to pass what saving a product already requires, which also counts products that are off.
 * The desktop app applies the same rules. `items` never includes products deleted for good.
 */
export type ConflictField = 'name' | 'sku' | 'barcode'

type Codes = { id: string; sku?: string | null; barcode?: string | null; deletedAt?: string | null }
export type ReactivationVariation = Codes & { name: string; isActive: boolean }
export type ReactivationItem = Codes & {
  name: string
  isActive: boolean
  productType?: string | null
  variations: readonly ReactivationVariation[]
}

/** New values typed by the user, by `conflictKey`. */
export type Edits = Readonly<Record<string, string>>

export type Conflict = {
  key: string
  field: ConflictField
  value: string
  variationId: string | null
  variationName: string | null
  otherName: string
  otherActive: boolean
}

export const conflictKey = (variationId: string | null, field: ConflictField): string => `${variationId ?? ''}:${field}`

const fold = (value: string | null | undefined): string => (value ?? '').trim().toLowerCase()
const on = (row: { isActive: boolean; deletedAt?: string | null }): boolean => row.isActive && !row.deletedAt

/** The rows of a product that can be scanned: a variation product's own codes are inert. */
function sellableRows(item: ReactivationItem): { variation: ReactivationVariation | null; row: Codes }[] {
  if (item.productType === 'VARIATION') return item.variations.filter(on).map((v) => ({ variation: v, row: v }))
  const own = { variation: null, row: item as Codes }
  return item.productType === 'SINGLE' ? [own] : [own, ...item.variations.filter(on).map((v) => ({ variation: v, row: v as Codes }))]
}

function codeHolder(others: readonly ReactivationItem[], field: 'sku' | 'barcode', value: string, unchanged: boolean): ReactivationItem | undefined {
  if (unchanged) return others.find((other) => on(other) && sellableRows(other).some(({ row }) => fold(row[field]) === value))
  return others.find((other) => (!other.deletedAt && fold(other[field]) === value) || other.variations.some((v) => !v.deletedAt && fold(v[field]) === value))
}

export function activationConflicts(items: readonly ReactivationItem[], item: ReactivationItem, edits: Edits = {}): Conflict[] {
  const others = items.filter((other) => other.id !== item.id)
  const conflicts: Conflict[] = []
  const add = (variation: ReactivationVariation | null, field: ConflictField, value: string, other: ReactivationItem | undefined) =>
    conflicts.push({
      key: conflictKey(variation?.id ?? null, field),
      field,
      value,
      variationId: variation?.id ?? null,
      variationName: variation?.name ?? null,
      otherName: other?.name ?? item.name,
      otherActive: other ? on(other) : true
    })

  const name = edits[conflictKey(null, 'name')] ?? item.name
  const sameName = fold(name) === fold(item.name)
  const namesake = fold(name) ? others.find((other) => fold(other.name) === fold(name) && (!sameName || on(other))) : undefined
  if (namesake) add(null, 'name', name, namesake)

  for (const field of ['sku', 'barcode'] as const) {
    const seen = new Set<string>()
    for (const { variation, row } of sellableRows(item)) {
      const value = edits[conflictKey(variation?.id ?? null, field)] ?? row[field] ?? ''
      const code = fold(value)
      if (!code) continue
      const unchanged = code === fold(row[field])
      const holder = codeHolder(others, field, code, unchanged)
      // Two of this product's own rows given the same new code.
      const repeated = !unchanged && seen.has(code)
      seen.add(code)
      if (holder || repeated) add(variation, field, value, holder)
    }
  }
  return conflicts
}
