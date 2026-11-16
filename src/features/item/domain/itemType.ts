// How a product is sold is the user's explicit choice (item.productType), not something guessed from its price or
// from whether variation rows exist. A SINGLE product keeps any variation rows it has (nothing is deleted when the
// type changes) but they are inert: never listed, priced or counted. Items from before the column existed fall back
// to whether they have active variations. Port of mmPosWeb app/item/itemType.js.

type VariationLike = { isActive?: boolean }
type ItemLike = { productType?: string | null; variations?: readonly VariationLike[] }

const isActiveVariation = (v: VariationLike): boolean => v.isActive !== false

export function isVariationProduct(item: ItemLike): boolean {
  if (item.productType === 'VARIATION') return true
  if (item.productType === 'SINGLE') return false
  return (item.variations ?? []).some(isActiveVariation)
}

/** The variations that count for this product: none at all for a SINGLE one. */
export function getActiveVariations<V extends VariationLike>(item: { productType?: string | null; variations?: readonly V[] }): V[] {
  return isVariationProduct(item) ? (item.variations ?? []).filter(isActiveVariation) : []
}

/**
 * Once an item has active variations, item.price is unused (each variation carries its own price), so the list shows
 * a range instead of a misleading $0.00. Null when there are no active variations.
 */
export function priceRange(item: { productType?: string | null; variations?: readonly (VariationLike & { price: number })[] }): { min: number; max: number } | null {
  const prices = getActiveVariations(item).map((v) => Number(v.price ?? 0))
  return prices.length === 0 ? null : { min: Math.min(...prices), max: Math.max(...prices) }
}
