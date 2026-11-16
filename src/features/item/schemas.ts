import { z } from 'zod'
import { flag, list, nullableNum, num, optStr, str } from '../../shared/api/schema.ts'

export const variationSchema = z.object({
  id: z.string(),
  itemId: optStr,
  name: str,
  price: num,
  cost: nullableNum,
  isActive: flag,
  sku: optStr,
  barcode: optStr
})
export type Variation = z.infer<typeof variationSchema>

/** `items` / `item` (mmPosWeb api/item.gql.js). Modifiers and recipes are parsed lightly (they are shown, not edited, here). */
export const itemSchema = z.object({
  id: z.string(),
  name: str,
  price: num,
  cost: nullableNum,
  taxRate: nullableNum,
  sku: optStr,
  barcode: optStr,
  isActive: flag,
  trackInventory: flag,
  inventoryMode: optStr,
  productType: optStr,
  variablePrice: flag,
  soldByWeight: flag,
  locationIds: list(z.string()),
  categoryId: optStr,
  variations: list(variationSchema),
  modifiers: list(z.object({ id: str, modifier: z.object({ id: str, name: str, price: num }).nullish() })),
  recipes: list(z.object({ id: str, ingredientName: optStr, quantity: num })),
  createdAt: optStr,
  updatedAt: optStr
})
export type Item = z.infer<typeof itemSchema>

export const itemsResponseSchema = z.object({ items: list(itemSchema) })
export const itemResponseSchema = z.object({ item: itemSchema.nullish() })

const base = { success: z.boolean(), message: optStr }
export const createItemResponseSchema = z.object({ createItem: z.object({ ...base, item: itemSchema.nullish() }) })
export const updateItemResponseSchema = z.object({ updateItem: z.object({ ...base, item: itemSchema.partial().nullish() }) })
export const toggleItemResponseSchema = (key: string) => z.object({ [key]: z.object(base) })
export const variationResponseSchema = (key: string) => z.object({ [key]: z.object({ ...base, variation: variationSchema.nullish() }) })
export const bulkLocationsResponseSchema = z.object({ bulkSetItemLocations: z.object({ ...base, count: num }) })
