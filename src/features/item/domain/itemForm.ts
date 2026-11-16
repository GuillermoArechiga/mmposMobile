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
  soldByWeight: false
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
  soldByWeight: item.soldByWeight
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

export function toCreatePayload(values: ItemFormValues): Record<string, unknown> {
  return {
    name: values.name.trim(),
    categoryId: values.categoryId || null,
    price: parseDecimal(values.price) ?? 0,
    cost: values.cost.trim() ? parseDecimal(values.cost) : null,
    sku: textOrNull(values.sku),
    barcode: textOrNull(values.barcode),
    trackInventory: values.trackInventory,
    productType: 'SINGLE',
    variablePrice: values.variablePrice,
    soldByWeight: values.soldByWeight
  }
}

/** What the web's edit form saves (cost has its own panel with a history, so it is not part of this). */
export function toUpdatePayload(id: string, values: ItemFormValues, options: { variation: boolean }): Record<string, unknown> {
  return {
    id,
    name: values.name.trim(),
    categoryId: values.categoryId || null,
    price: options.variation ? 0 : (parseDecimal(values.price) ?? 0),
    sku: textOrNull(values.sku),
    barcode: textOrNull(values.barcode),
    trackInventory: values.trackInventory,
    variablePrice: values.variablePrice,
    soldByWeight: values.soldByWeight
  }
}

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
