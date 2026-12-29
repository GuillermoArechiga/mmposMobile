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

export type CodeField = 'sku' | 'barcode'
/** The name of whatever already holds each code that is taken. */
export type CodeConflicts = Partial<Record<CodeField, string>>
type Named = Codes & { name?: string | null }
type ExistingProduct = Named & { id: string; archivedAt?: string | null; variations?: readonly (Named & { id: string })[] }

/**
 * Which of a SKU / barcode being typed is already taken, so the form can say so under the field before anything is
 * saved. Mirrors the server: unique across every product and variation of the business (any case), deleted rows and
 * archived products' variations excluded; a product's own codes never clash with its own variations, and a
 * variation being edited never clashes with itself.
 * `others` are codes held by siblings that are not saved yet (the product's own codes, variations still pending).
 */
export function findCodeConflicts(
  items: readonly ExistingProduct[],
  codes: { sku?: string | null; barcode?: string | null },
  scope: { itemId?: string | null; variationId?: string | null; others?: readonly Named[] } = {}
): CodeConflicts {
  const out: CodeConflicts = {}
  for (const field of ['sku', 'barcode'] as const) {
    const value = (codes[field] ?? '').trim().toLowerCase()
    if (!value) continue
    const sibling = (scope.others ?? []).find((o) => same(o[field], value))
    if (sibling) {
      out[field] = sibling.name ?? ''
      continue
    }
    for (const item of items) {
      if (!item.deletedAt && item.id !== scope.itemId && same(item[field], value)) {
        out[field] = item.name ?? ''
        break
      }
      const variation = item.archivedAt ? undefined : (item.variations ?? []).find((v) => !v.deletedAt && v.id !== scope.variationId && same(v[field], value))
      if (variation) {
        out[field] = variation.name ? `${item.name ?? ''} · ${variation.name}` : (item.name ?? '')
        break
      }
    }
  }
  return out
}
