import { isLowStock, stockRowName } from './stock.ts'

type Filterable = {
  itemName: string
  variationName: string | null
  categoryName: string | null
  sku: string | null
  barcode: string | null
  quantity: number
  minStock: number | null
  itemActive: boolean
}

const fold = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()

/**
 * Client-side filter for the stock list (the whole location's stock arrives in
 * one answer). Search ignores case and accents — "cafe" finds "Café" — and
 * matches name, variation, category, SKU and barcode.
 */
export function filterStock<T extends Filterable>(rows: readonly T[], input: { search: string; lowOnly: boolean }): T[] {
  const term = fold(input.search.trim())
  return rows.filter((row) => {
    if (!row.itemActive) return false
    if (input.lowOnly && !isLowStock(row)) return false
    if (!term) return true
    const haystack = fold([stockRowName(row), row.categoryName, row.sku, row.barcode].filter(Boolean).join(' '))
    return haystack.includes(term)
  })
}
