import { parseDecimal } from '../../../shared/format/parseDecimal.ts'

export type ProductType = 'SINGLE' | 'VARIATION'

export type ItemFormValues = {
  name: string
  categoryId: string | null
  price: string
  cost: string
  sku: string
  barcode: string
  trackInventory: boolean
  variablePrice: boolean
  soldByWeight: boolean
  /** Where the product is sold; empty = every location. */
  locationIds: string[]
  /** Only on a main POS (see `printer` below). */
  printerId: string | null
}

export const emptyItemForm = (): ItemFormValues => ({
  name: '',
  categoryId: null,
  price: '',
  cost: '',
  sku: '',
  barcode: '',
  trackInventory: false,
  variablePrice: false,
  soldByWeight: false,
  locationIds: [],
  printerId: null
})

type ItemLike = {
  name: string
  categoryId: string | null
  price: number
  cost: number | null
  sku: string | null
  barcode: string | null
  trackInventory: boolean
  variablePrice: boolean
  soldByWeight: boolean
  locationIds?: readonly string[]
  printerId?: string | null
}

export const formFromItem = (item: ItemLike): ItemFormValues => ({
  name: item.name,
  categoryId: item.categoryId,
  price: item.price ? String(item.price) : item.variablePrice ? '' : String(item.price),
  cost: item.cost === null ? '' : String(item.cost),
  sku: item.sku ?? '',
  barcode: item.barcode ?? '',
  trackInventory: item.trackInventory,
  variablePrice: item.variablePrice,
  soldByWeight: item.soldByWeight,
  locationIds: [...(item.locationIds ?? [])],
  printerId: item.printerId ?? null
})

/** Variable price (typed at the till) and sold-by-weight cannot be on together; turning one on turns the other off. */
export function withFlag(values: ItemFormValues, key: 'variablePrice' | 'soldByWeight', on: boolean): ItemFormValues {
  const next = { ...values, [key]: on }
  if (on && key === 'variablePrice') return { ...next, soldByWeight: false, price: '0' }
  if (on && key === 'soldByWeight') return { ...next, variablePrice: false }
  return next
}

export type ItemFormErrors = Partial<Record<'name' | 'price' | 'cost', string>>

/** Errors are `items` i18n keys. A price is needed unless it is typed at the till or set per variation. */
export function validateItemForm(values: ItemFormValues, options: { priceRequired: boolean }): ItemFormErrors {
  const errors: ItemFormErrors = {}
  if (!values.name.trim()) errors.name = 'errors.nameRequired'
  if (options.priceRequired && parseDecimal(values.price) === null) errors.price = 'errors.priceRequired'
  if (values.cost.trim() && parseDecimal(values.cost) === null) errors.cost = 'variations.costInvalid'
  return errors
}

const textOrNull = (text: string): string | null => text.trim() || null

/**
 * A new product. A VARIATION one carries no price, cost or codes of its own (each variation has them) and can never be
 * variable-price or sold by weight (the server rejects that combination). `printer`: on a main POS, the only place that knows a product's printer.
 */
export function toCreatePayload(values: ItemFormValues, productType: ProductType = 'SINGLE', { printer = false }: { printer?: boolean } = {}): Record<string, unknown> {
  const variation = productType === 'VARIATION'
  return {
    name: values.name.trim(),
    categoryId: values.categoryId || null,
    price: variation ? 0 : (parseDecimal(values.price) ?? 0),
    cost: !variation && values.cost.trim() ? parseDecimal(values.cost) : null,
    sku: variation ? null : textOrNull(values.sku),
    barcode: variation ? null : textOrNull(values.barcode),
    trackInventory: values.trackInventory,
    productType,
    variablePrice: variation ? false : values.variablePrice,
    soldByWeight: variation ? false : values.soldByWeight,
    locationIds: [...values.locationIds],
    ...(printer ? { printerId: values.printerId } : {})
  }
}

/**
 * What the edit form autosaves (cost has its own panel with a history, so it is not part of this). A variation
 * product never sends a price: its stored single price is kept, so switching back to "single" finds it intact.
 */
export function toUpdatePayload(id: string, values: ItemFormValues, options: { variation: boolean; printer?: boolean }): Record<string, unknown> {
  return {
    id,
    name: values.name.trim(),
    categoryId: values.categoryId || null,
    ...(options.variation ? {} : { price: parseDecimal(values.price) ?? 0 }),
    sku: textOrNull(values.sku),
    barcode: textOrNull(values.barcode),
    trackInventory: values.trackInventory,
    variablePrice: values.variablePrice,
    soldByWeight: values.soldByWeight,
    locationIds: [...values.locationIds],
    ...(options.printer ? { printerId: values.printerId } : {})
  }
}

/** Turn a location on/off for the product (order kept stable for autosave comparisons). */
export const toggleLocation = (ids: readonly string[], id: string): string[] => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id])

// ── starting stock (create only; afterwards stock lives in Inventory) ───────

export type StockValues = { quantity: string; minStock: string; maxStock: string }
export const emptyStock = (): StockValues => ({ quantity: '', minStock: '', maxStock: '' })

/** Blank quantity starts at 0, blank min/max mean "no alert / no cap". Anything typed must be a number ≥ 0. */
export function parseStock(values: StockValues): { quantity: number; minStock: number | null; maxStock: number | null } | null {
  const quantity = values.quantity.trim() ? parseDecimal(values.quantity) : 0
  const minStock = values.minStock.trim() ? parseDecimal(values.minStock) : null
  const maxStock = values.maxStock.trim() ? parseDecimal(values.maxStock) : null
  if (quantity === null || (values.minStock.trim() && minStock === null) || (values.maxStock.trim() && maxStock === null)) return null
  return { quantity, minStock, maxStock }
}

// ── cost (edit: its own confirmed action, every value goes to the history) ──

/** The new cost to confirm, or null when the text is not a number ≥ 0 or equals the current cost. Rounded to cents. */
export function costToConfirm(text: string, current: number | null): number | null {
  const value = parseDecimal(text)
  if (value === null) return null
  const rounded = Math.round(value * 100) / 100
  return rounded === current ? null : rounded
}

type CostEntry = { variationId: string | null; cost: number | null; previousCost: number | null }

/** Previous → current for the product itself (variationId null) or one variation; history arrives newest first. */
export function costChange(history: readonly CostEntry[], variationId: string | null, currentCost: number | null): { previous: number | null; current: number | null } {
  const latest = history.find((h) => (h.variationId ?? null) === variationId)
  return { previous: latest?.previousCost ?? null, current: latest?.cost ?? currentCost }
}

// ── recipes ─────────────────────────────────────────────────────────────────

/** The same ingredient (and variation) can be in a recipe only once; the server does not stop a second row. */
export const isDuplicateIngredient = (rows: readonly { ingredientId: string | null; ingredientVariationId: string | null }[], ingredientId: string, variationId: string | null): boolean =>
  rows.some((r) => r.ingredientId === ingredientId && (r.ingredientVariationId ?? null) === variationId)

/** Modifier prices: a number ≥ 0 (an empty price is not 0). */
export const validModifier = (name: string, price: string): boolean => name.trim().length > 0 && parseDecimal(price) !== null

// ── variations ──────────────────────────────────────────────────────────────

export type VariationFormValues = { name: string; price: string; cost: string; sku: string; barcode: string }
export const emptyVariationForm = (): VariationFormValues => ({ name: '', price: '', cost: '', sku: '', barcode: '' })

export function validateVariationForm(values: VariationFormValues): Partial<Record<'name' | 'price' | 'cost', string>> {
  const errors: Partial<Record<'name' | 'price' | 'cost', string>> = {}
  if (!values.name.trim()) errors.name = 'variations.nameRequired'
  if (parseDecimal(values.price) === null) errors.price = 'form.invalidPrice'
  if (values.cost.trim() && parseDecimal(values.cost) === null) errors.cost = 'variations.costInvalid'
  return errors
}

export function toVariationPayload(values: VariationFormValues, itemId?: string): Record<string, unknown> {
  return {
    ...(itemId ? { itemId } : {}),
    name: values.name.trim(),
    price: parseDecimal(values.price) ?? 0,
    cost: values.cost.trim() ? parseDecimal(values.cost) : null,
    sku: textOrNull(values.sku),
    barcode: textOrNull(values.barcode)
  }
}
