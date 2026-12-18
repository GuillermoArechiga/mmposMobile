/**
 * Which product already holds what is about to be saved, so the form can offer to open it instead of only refusing.
 * Mirrors the server's rules: names are unique across every product (turned off and deleted ones too); SKUs and
 * barcodes across every product and variation that is not deleted.
 */
export type DuplicateField = 'name' | 'sku' | 'barcode'

type Codes = { sku?: string | null; barcode?: string | null; deletedAt?: string | null }
type ExistingItem = Codes & { name: string; variations?: readonly Codes[] }
export type NewProduct = { name: string; sku?: string | null; barcode?: string | null; variations?: readonly Codes[] }

const same = (a: string | null | undefined, b: string): boolean => (a ?? '').trim().toLowerCase() === b

export function findDuplicate<T extends ExistingItem>(items: readonly T[], input: NewProduct): { item: T; field: DuplicateField } | null {
  const name = input.name.trim().toLowerCase()
  const byName = name ? items.find((i) => same(i.name, name)) : undefined
  if (byName) return { item: byName, field: 'name' }

  for (const field of ['sku', 'barcode'] as const) {
    const values = [input, ...(input.variations ?? [])].map((v) => (v[field] ?? '').trim().toLowerCase()).filter(Boolean)
    for (const value of values) {
      const owner = items.find((i) => (!i.deletedAt && same(i[field], value)) || (i.variations ?? []).some((v) => !v.deletedAt && same(v[field], value)))
      if (owner) return { item: owner, field }
    }
  }
  return null
}
