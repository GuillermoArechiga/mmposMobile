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
  barcode: optStr,
  photoId: optStr,
  deletedAt: optStr
})
export type Variation = z.infer<typeof variationSchema>

/** A business-wide modifier (extra cheese, no onion): shared by every product it is linked to. */
export const modifierSchema = z.object({ id: z.string(), name: str, price: num, isActive: flag, photoId: optStr })
export type Modifier = z.infer<typeof modifierSchema>

/** The link between one product and a modifier (`id` is the link; deleting it unlinks, the modifier stays). */
export const itemModifierSchema = z.object({ id: str, modifierId: optStr, isActive: flag, modifier: modifierSchema.partial({ isActive: true }).nullish() })
export type ItemModifier = z.infer<typeof itemModifierSchema>

/** One ingredient of a recipe/combo: selling the product takes `quantity` of it from stock. */
export const recipeSchema = z.object({ id: str, ingredientId: optStr, ingredientVariationId: optStr, quantity: num, ingredientName: optStr, ingredientVariationName: optStr })
export type Recipe = z.infer<typeof recipeSchema>

/** `items` / `item` (mmPosWeb api/item.gql.js). */
export const itemSchema = z.object({
  id: z.string(),
  name: str,
  price: num,
  cost: nullableNum,
  taxRate: nullableNum,
  sku: optStr,
  barcode: optStr,
  photoId: optStr,
  isActive: flag,
  deletedAt: optStr,
  trackInventory: flag,
  inventoryMode: optStr,
  productType: optStr,
  variablePrice: flag,
  soldByWeight: flag,
  locationIds: list(z.string()),
  categoryId: optStr,
  /** The printer its kitchen ticket goes to: only a main has it, it is never sent to the server. */
  printerId: optStr,
  variations: list(variationSchema),
  modifiers: list(itemModifierSchema),
  recipes: list(recipeSchema),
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

export const costHistorySchema = z.object({ id: str, itemId: optStr, variationId: optStr, cost: nullableNum, previousCost: nullableNum, source: optStr, createdAt: optStr })
export type CostHistoryEntry = z.infer<typeof costHistorySchema>
export const costHistoryResponseSchema = z.object({ itemCostHistory: list(costHistorySchema) })
export const modifiersResponseSchema = z.object({ modifiers: list(modifierSchema) })
export const itemModifierResponseSchema = (key: string) => z.object({ [key]: z.object({ ...base, itemModifier: itemModifierSchema.nullish() }) })
export const recipeResponseSchema = (key: string) => z.object({ [key]: z.object({ ...base, recipe: recipeSchema.nullish() }) })
