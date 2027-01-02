import type { Item } from '../../schemas'
import type { ModifierRow } from './ModifiersSection'
import type { RecipeRow } from './RecipesSection'

/** The extras and ingredients a product already has, as the form's sections list them. */
export const savedModifiers = (item: Item): ModifierRow[] =>
  item.modifiers
    .filter((m) => m.isActive)
    .map((m) => ({ key: m.id, modifierId: m.modifierId ?? m.modifier?.id ?? null, name: m.modifier?.name ?? '—', price: m.modifier?.price ?? 0, photoId: m.modifier?.photoId ?? null }))

export const savedRecipes = (item: Item): RecipeRow[] =>
  item.recipes.map((r) => ({ key: r.id, ingredientId: r.ingredientId, ingredientVariationId: r.ingredientVariationId, name: r.ingredientName ?? '—', variationName: r.ingredientVariationName, quantity: r.quantity }))
