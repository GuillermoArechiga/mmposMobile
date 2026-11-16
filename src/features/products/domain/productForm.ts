import { parseDecimal } from '../../../shared/format/parseDecimal.ts'

export type ProductFormValues = {
  name: string
  categoryId: string | null
  price: string
  cost: string
  sku: string
  barcode: string
  isActive: boolean
  trackInventory: boolean
  soldByWeight: boolean
}

export type ProductFormErrors = Partial<Record<'name' | 'price' | 'cost', string>>

export const emptyProductForm = (): ProductFormValues => ({
  name: '',
  categoryId: null,
  price: '',
  cost: '',
  sku: '',
  barcode: '',
  isActive: true,
  trackInventory: false,
  soldByWeight: false
})

type ProductLike = {
  name: string
  categoryId?: string | null
  price: number
  cost: number | null
  sku: string | null
  barcode: string | null
  isActive: boolean
  trackInventory: boolean
  soldByWeight: boolean
}

const toText = (value: number | null): string => (value === null ? '' : String(value))

export const formFromProduct = (product: ProductLike): ProductFormValues => ({
  name: product.name,
  categoryId: product.categoryId ?? null,
  price: toText(product.price),
  cost: toText(product.cost),
  sku: product.sku ?? '',
  barcode: product.barcode ?? '',
  isActive: product.isActive,
  trackInventory: product.trackInventory,
  soldByWeight: product.soldByWeight
})

/** Errors are i18n keys in the `products` namespace; empty object = can save. */
export function validateProductForm(values: ProductFormValues, options: { pricing: boolean }): ProductFormErrors {
  const errors: ProductFormErrors = {}
  if (!values.name.trim()) errors.name = 'nameRequired'
  if (options.pricing) {
    if (parseDecimal(values.price) === null) errors.price = 'priceInvalid'
    if (values.cost.trim() && parseDecimal(values.cost) === null) errors.cost = 'costInvalid'
  }
  return errors
}

const flagValue = (value: boolean): 0 | 1 => (value ? 1 : 0)

/**
 * The fields sent to item:create / item:update. A product with variations
 * (productType VARIATION) keeps its price/stock settings per variation, so for
 * it only name, category and active are sent (docs: product type is the source of truth).
 */
export function toProductPayload(
  values: ProductFormValues,
  options: { id?: string; pricing: boolean }
): Record<string, unknown> {
  const base: Record<string, unknown> = {
    name: values.name.trim(),
    categoryId: values.categoryId,
    isActive: flagValue(values.isActive)
  }
  if (options.pricing) {
    Object.assign(base, {
      price: parseDecimal(values.price) ?? 0,
      cost: values.cost.trim() ? parseDecimal(values.cost) : null,
      sku: values.sku.trim() || null,
      barcode: values.barcode.trim() || null,
      trackInventory: flagValue(values.trackInventory),
      soldByWeight: flagValue(values.soldByWeight)
    })
  }
  if (options.id) base.id = options.id
  else base.productType = 'SINGLE'
  return base
}
