import { toKg, type WeightUnit } from './weightUnits.ts'
import { dayToIso } from '../../../shared/format/day.ts'

export type RestockEntry = {
  key: string
  itemId: string
  variationId: string | null
  itemName: string
  variationName: string | null
  categoryName: string | null
  soldByWeight: boolean
  /** What the label / catalogue says, to match a scanned code exactly. */
  barcode?: string | null
  sku?: string | null
  /** Its inventory switch is off on the main: a count can be kept, but sales do not subtract from it. */
  untracked?: boolean
}

type SearchItem = {
  id: string
  name: string
  isActive: boolean
  inventoryMode?: string | null
  soldByWeight?: boolean
  barcode?: string | null
  sku?: string | null
  variations: readonly { id: string; name: string; isActive?: boolean; barcode?: string | null; sku?: string | null }[]
  recipes: readonly unknown[]
}

/** A combo (has a recipe) carries no stock of its own: selling it deducts its ingredients, so it can never be restocked. */
export const isRestockable = (item: Pick<SearchItem, 'isActive' | 'recipes'>): boolean => item.isActive && item.recipes.length === 0

/**
 * One selectable entry per sellable unit: a VARIATION-mode item has no stock of its own (every stock row is scoped to
 * a variation), so each active variation becomes its own entry; any other item is a single entry. Picking a result
 * always adds exactly one line.
 */
export function restockEntries(items: readonly SearchItem[], categoryNameOf: (id: string) => string | null = () => null): RestockEntry[] {
  const out: RestockEntry[] = []
  for (const item of items.filter(isRestockable)) {
    if (item.inventoryMode === 'VARIATION') {
      for (const v of item.variations.filter((x) => x.isActive !== false)) {
        out.push({ key: `${item.id}:${v.id}`, itemId: item.id, variationId: v.id, itemName: item.name, variationName: v.name, categoryName: categoryNameOf(item.id), soldByWeight: false, barcode: v.barcode ?? null, sku: v.sku ?? null })
      }
    } else {
      out.push({ key: item.id, itemId: item.id, variationId: null, itemName: item.name, variationName: null, categoryName: categoryNameOf(item.id), soldByWeight: Boolean(item.soldByWeight), barcode: item.barcode ?? null, sku: item.sku ?? null })
    }
  }
  return out
}

/** "Shirt · M" or just the name. */
export const entryTitle = (e: Pick<RestockEntry, 'itemName' | 'variationName'>): string => (e.variationName ? `${e.itemName} · ${e.variationName}` : e.itemName)

export type RestockLine = RestockEntry & { lineId: string; currentQty: number | null; qty: string; qtyUnit: WeightUnit; cost: string; date: string }

export const sameUnit = (a: { itemId: string; variationId: string | null }, b: { itemId: string; variationId: string | null }): boolean =>
  a.itemId === b.itemId && (a.variationId ?? null) === (b.variationId ?? null)

export const lineQtyKg = (l: Pick<RestockLine, 'soldByWeight' | 'qty' | 'qtyUnit'>): number => (l.soldByWeight ? toKg(l.qty, l.qtyUnit) : Number(l.qty))

/** Lines with a quantity above zero: the ones that will be sent. */
export const validLines = (lines: readonly RestockLine[]): RestockLine[] => lines.filter((l) => l.qty && lineQtyKg(l) > 0)

export function toBatchItems(lines: readonly RestockLine[]) {
  return validLines(lines).map((l) => ({
    itemId: l.itemId,
    variationId: l.variationId ?? null,
    quantity: lineQtyKg(l),
    movementDate: dayToIso(l.date)
  }))
}

/** Lines that also carry a valid new cost to apply after the restock. */
export const costLines = (lines: readonly RestockLine[]): RestockLine[] =>
  validLines(lines).filter((l) => l.cost !== '' && Number.isFinite(Number(l.cost)) && Number(l.cost) >= 0)

export const resultingQty = (l: RestockLine): number | null => (l.currentQty === null || !(lineQtyKg(l) > 0) ? null : Math.round((l.currentQty + lineQtyKg(l)) * 100000) / 100000)
