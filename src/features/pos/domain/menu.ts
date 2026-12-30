// Port of the Electron POS catalog rules (mmPosApp renderer pos/restaurant/components/MenuGrid.jsx,
// item/services/itemService.js, shared/orderEntryLimits.js). Pure: tested with node --test.

export type PosKind = 'restaurant' | 'retail'

/** Which POS the main runs (device.posType on the main; unknown/absent = retail, like the desktop). */
export const posKind = (posType: string | null | undefined): PosKind => (String(posType ?? '').toUpperCase() === 'RESTAURANT' ? 'restaurant' : 'retail')

/** The Electron order-entry limits (the main rejects anything outside them). */
export const MAX_QUANTITY = 9999
export const MAX_UNIT_PRICE = 999999

type VariationLike = { id: string; isActive: boolean; price: number }
type ModifierLinkLike = {
  isActive: boolean
  modifier?: { isActive: boolean } | null
}
type ItemLike = {
  id: string
  name: string
  sku: string | null
  barcode: string | null
  isActive: boolean
  deletedAt?: string | null
  categoryId: string | null
  productType: string | null
  variablePrice: boolean
  soldByWeight: boolean
  locationIds: readonly string[]
  variations: readonly VariationLike[]
  modifiers: readonly ModifierLinkLike[]
}

export const activeVariations = <V extends VariationLike>(item: { productType: string | null; variations: readonly V[] }): V[] =>
  item.productType === 'SINGLE' ? [] : item.variations.filter((v) => v.isActive)

/** From the cheapest to the dearest variation; null without any. */
export function priceRange<V extends VariationLike>(item: { productType: string | null; variations: readonly V[] }): { min: number; max: number } | null {
  const prices = activeVariations(item).map((v) => v.price)
  return prices.length ? { min: Math.min(...prices), max: Math.max(...prices) } : null
}

export const activeModifiers = <M extends ModifierLinkLike>(item: { modifiers: readonly M[] }): M[] => item.modifiers.filter((m) => m.isActive && m.modifier && m.modifier.isActive)

/** Can this product be sold here: active, not deleted, sold at this location (no locations = everywhere). */
export function isSellable(item: ItemLike, locationId: string | null): boolean {
  if (!item.isActive || item.deletedAt) return false
  if (item.productType === 'VARIATION' && activeVariations(item).length === 0) return false
  return item.locationIds.length === 0 || (locationId !== null && item.locationIds.includes(locationId))
}

const fold = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** The menu grid: sellable items of a category (null = all) matching the search by name, SKU or barcode. */
export function filterMenu<T extends ItemLike>(
  items: readonly T[],
  options: {
    locationId: string | null
    categoryId: string | null
    search: string
  }
): T[] {
  const term = fold(options.search.trim())
  return items.filter((item) => {
    if (!isSellable(item, options.locationId)) return false
    if (options.categoryId && item.categoryId !== options.categoryId) return false
    if (!term) return true
    return fold(item.name).includes(term) || fold(item.sku ?? '').includes(term) || fold(item.barcode ?? '').includes(term)
  })
}

/**
 * What tapping a product does: weigh it, type its price, pick a variation / modifiers, or add it straight away.
 * Unlike the desktop, an item without variations but with modifiers still opens the options sheet.
 */
export function addActionFor(item: ItemLike): 'weight' | 'price' | 'options' | 'direct' {
  if (item.soldByWeight) return 'weight'
  const options = activeVariations(item).length > 0 || activeModifiers(item).length > 0
  if (item.variablePrice && !options) return 'price'
  return options ? 'options' : 'direct'
}

/** Its price is typed at the sale. Variations carry prices of their own. */
export const asksPrice = (item: { variablePrice: boolean; productType: string | null; variations: readonly VariationLike[] }): boolean => item.variablePrice && activeVariations(item).length === 0

/** A price that can be charged: not a scanned barcode. */
export const isUnitPrice = (price: number | null): price is number => price !== null && price >= 0 && price <= MAX_UNIT_PRICE

/** Weighed sale: grams → kg, or an amount of money → kg at the price per kg. Null when it is not a usable quantity. */
export function weightToQuantity(input: { mode: 'grams' | 'amount'; value: number; pricePerKg: number }): number | null {
  if (!Number.isFinite(input.value) || input.value <= 0) return null
  // Exact: rounding the weight here would charge 19.98 to who asked for 20.00.
  const kg = input.mode === 'grams' ? input.value / 1000 : input.pricePerKg > 0 ? input.value / input.pricePerKg : NaN
  if (!Number.isFinite(kg) || kg <= 0 || kg > MAX_QUANTITY) return null
  return kg
}
