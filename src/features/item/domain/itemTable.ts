import { getActiveVariations } from './itemType.ts'
import type { Item } from '../schemas.ts'

export type ItemTableRow = {
  key: string
  itemId: string
  variationId: string | null
  name: string
  variationName: string | null
  categoryId: string | null
  photoId: string | null
  sku: string | null
  barcode: string | null
  /** Null: it is typed when selling. */
  price: number | null
  cost: number | null
  margin: number | null
  perKg: boolean
  active: boolean
}

/** The desktop's ItemVariationTable: a row for each thing that is sold, so a product with variations is one per variation. */
export function itemTableRows(items: readonly Item[]): ItemTableRow[] {
  return items.flatMap((item) => {
    const row = (from: { id: string; price: number; cost: number | null; sku: string | null; barcode: string | null; isActive: boolean }, variationName: string | null, photoId: string | null): ItemTableRow => {
      const variation = variationName !== null
      const price = item.variablePrice && !variation ? null : from.price
      return {
        key: from.id,
        itemId: item.id,
        variationId: variation ? from.id : null,
        name: item.name,
        variationName,
        categoryId: item.categoryId,
        photoId,
        sku: from.sku,
        barcode: from.barcode,
        price,
        cost: from.cost,
        margin: price === null || from.cost === null ? null : price - from.cost,
        perKg: item.soldByWeight && !variation,
        active: from.isActive
      }
    }
    const variations = getActiveVariations(item)
    if (variations.length === 0) return [row(item, null, item.photoId)]
    return variations.map((v) => row({ ...v, cost: v.cost ?? item.cost }, v.name, v.photoId ?? item.photoId))
  })
}
