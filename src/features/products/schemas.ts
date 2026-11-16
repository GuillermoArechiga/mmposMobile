import { z } from 'zod'
import { flag, list, nullableNum, num, optStr, page, str } from '../../shared/api/schema.ts'

/** One row of item:getPage (the catalog list). */
export const productSchema = z.object({
  id: z.string(),
  name: str,
  categoryId: optStr,
  categoryName: optStr,
  price: num,
  cost: nullableNum,
  sku: optStr,
  barcode: optStr,
  isActive: flag,
  trackInventory: flag,
  soldByWeight: flag,
  productType: str,
  variations: list(z.object({ id: str, name: str, price: nullableNum }))
})
export type Product = z.infer<typeof productSchema>

export const productsPageSchema = page(productSchema).extend({
  counts: z
    .object({ active: num, off: num })
    .nullish()
    .transform((c) => c ?? { active: 0, off: 0 })
})
export type ProductsPage = z.infer<typeof productsPageSchema>

/** One row of inventory:getStock (a product or one of its variations at the location). */
export const stockRowSchema = z.object({
  id: z.string(),
  itemId: z.string(),
  variationId: optStr,
  quantity: num,
  minStock: nullableNum,
  maxStock: nullableNum,
  itemName: str,
  variationName: optStr,
  categoryName: optStr,
  sku: optStr,
  barcode: optStr,
  itemActive: flag,
  soldByWeight: flag
})
export type StockRow = z.infer<typeof stockRowSchema>
export const stockSchema = list(stockRowSchema)

export const movementSchema = z.object({
  id: z.string(),
  type: str,
  quantity: num,
  previousQuantity: nullableNum,
  newQuantity: nullableNum,
  reason: optStr,
  createdAt: optStr,
  createdByName: optStr
})
export type Movement = z.infer<typeof movementSchema>

export const movementsSchema = z.object({ movements: list(movementSchema) })
