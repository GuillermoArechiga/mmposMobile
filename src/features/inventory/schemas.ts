import { z } from 'zod'
import { flag, list, nullableNum, num, optStr, str } from '../../shared/api/schema.ts'

/** One stock row: an item (or one of its variations) at a location. */
export const stockEntrySchema = z.object({
  id: z.string(),
  locationId: optStr,
  itemId: z.string(),
  variationId: optStr,
  variationName: optStr,
  quantity: num,
  minStock: nullableNum,
  maxStock: nullableNum,
  avgCost: nullableNum,
  lastCost: nullableNum,
  cost: nullableNum,
  price: nullableNum,
  itemName: str,
  itemActive: flag,
  soldByWeight: flag,
  categoryId: optStr,
  categoryName: optStr,
  updatedAt: optStr,
  // Only a main POS answers these.
  sku: optStr,
  barcode: optStr,
  version: nullableNum
})
export type StockEntry = z.infer<typeof stockEntrySchema>
export const stockResponseSchema = z.object({ inventoryStock: list(stockEntrySchema) })

export const movementSchema = z.object({
  id: z.string(),
  locationId: optStr,
  itemId: optStr,
  variationId: optStr,
  variationName: optStr,
  type: str,
  quantity: num,
  previousQuantity: nullableNum,
  newQuantity: nullableNum,
  reason: optStr,
  createdByName: optStr,
  createdAt: optStr,
  itemName: str
})
export type Movement = z.infer<typeof movementSchema>
export const movementsResponseSchema = z.object({
  inventoryMovements: z.object({ total: num, movements: list(movementSchema) })
})

const base = { success: z.boolean(), message: optStr }
export const adjustResponseSchema = z.object({ adjustInventory: z.object({ ...base, movement: movementSchema.nullish() }) })
export const batchRestockResponseSchema = z.object({ batchRestockInventory: z.object({ ...base, count: num }) })
export const initResponseSchema = z.object({ initInventoryItem: z.object({ ...base, entry: stockEntrySchema.nullish() }) })
export const thresholdsResponseSchema = z.object({ updateInventoryThresholds: z.object({ ...base, entry: stockEntrySchema.partial().nullish() }) })

// The main device's answers for quick inventory (LAN inventory mode): SQLite rows, so flags arrive as 0/1.
const mainVariationSchema = z.object({ id: z.string(), name: str, isActive: flag, barcode: optStr, sku: optStr })
export const mainItemSchema = z.object({
  id: z.string(),
  name: str,
  isActive: flag,
  inventoryMode: optStr,
  soldByWeight: flag,
  trackInventory: flag,
  barcode: optStr,
  sku: optStr,
  categoryName: optStr,
  variations: list(mainVariationSchema),
  recipes: list(z.unknown())
})
export const mainStockSchema = z.object({ quantity: num }).nullish()
export const mainStockListSchema = list(z.object({ itemId: z.string(), variationId: optStr, quantity: num }))
export const quickSaveSchema = z.object({ changed: z.boolean() })
