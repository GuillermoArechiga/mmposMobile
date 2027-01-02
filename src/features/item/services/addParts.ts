import { inventoryService } from '@/features/inventory/services/inventoryService'
import type { ModifierRow } from '../components/form/ModifiersSection'
import type { PendingVariation } from '../components/form/PendingVariationsSection'
import type { RecipeRow } from '../components/form/RecipesSection'
import { parseStock, toVariationPayload } from '../domain/itemForm'
import { itemService } from './itemService'

type Parts = {
  itemId: string
  /** Where its first stock goes, or null when it does not track any. */
  stockLocation: string | null
  /** The first stock of a product without variations, and what to call it if it fails. */
  stock: { label: string; counts: NonNullable<ReturnType<typeof parseStock>> } | null
  variations: PendingVariation[]
  modifiers: ModifierRow[]
  recipes: RecipeRow[]
}

/**
 * Everything that is saved after a new product, one piece at a time. The product exists already, so one that fails does
 * not stop the others: it answers the names of the ones that did.
 */
export async function addParts({ itemId, stockLocation, stock, variations, modifiers, recipes }: Parts): Promise<string[]> {
  const failed: string[] = []
  const step = async (label: string, run: () => Promise<unknown>) => {
    try {
      await run()
    } catch {
      failed.push(label)
    }
  }

  if (stock && stockLocation) await step(stock.label, () => inventoryService.init({ locationId: stockLocation, itemId, variationId: null, ...stock.counts }))
  for (const { values, photoId, stock: typed } of variations) {
    await step(values.name, async () => {
      const variationId = await itemService.createVariation({ ...toVariationPayload(values, itemId), ...(photoId ? { photoId } : {}) })
      const counts = parseStock(typed)
      if (stockLocation && variationId && counts) await inventoryService.init({ locationId: stockLocation, itemId, variationId, ...counts })
    })
  }
  for (const { modifierId, name, price, photoId } of modifiers) {
    await step(name, () => (modifierId ? itemService.linkModifier({ itemId, modifierId }) : itemService.createModifier({ itemId, name, price, ...(photoId ? { photoId } : {}) })))
  }
  for (const { name, ingredientId, ingredientVariationId, quantity } of recipes) {
    await step(name, () => itemService.createRecipe({ itemId, ingredientId: ingredientId ?? '', ingredientVariationId, quantity }))
  }
  return failed
}
