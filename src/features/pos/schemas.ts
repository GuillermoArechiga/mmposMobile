import { z } from 'zod'
import { flag, list, nullableNum, num, optStr, str } from '../../shared/api/schema.ts'

// Answers of the main device's IPC channels over /rpc (mmPosApp src/main/db/services/*). Tolerant: extra fields are
// ignored, and only what the POS uses is required.

export const staffUserSchema = z.object({
  id: z.string(),
  name: str,
  lastName: optStr,
  role: str,
  locationId: optStr,
  // What the business lets this role do. Missing from an older main (shared/lan/staffPermissions.ts).
  permissions: z.array(z.string()).nullish()
})
export const unlockSchema = z.object({
  session: z.string(),
  user: staffUserSchema,
  idleMs: num
})

/** `station:getContext`: the main's business and device (location, POS type). */
export const contextSchema = z.object({
  signedIn: flag,
  business: z.object({ id: optStr, name: optStr, currency: optStr, language: optStr }).nullish(),
  device: z.object({ id: optStr, name: optStr, locationId: optStr, posType: optStr }).nullish()
})
export type PosContext = z.infer<typeof contextSchema>

export const shiftSchema = z.object({
  id: z.string(),
  locationId: optStr,
  status: optStr,
  openedAt: optStr,
  cashSession: z.object({ openingCash: nullableNum }).nullish()
})
export type Shift = z.infer<typeof shiftSchema>

export const modifierLinkSchema = z.object({
  id: z.string(),
  modifierId: optStr,
  isActive: flag,
  modifier: z.object({ id: z.string(), name: str, price: num, isActive: flag, photoId: optStr }).nullish()
})
export const variationSchema = z.object({
  id: z.string(),
  name: str,
  price: num,
  isActive: flag,
  sku: optStr,
  barcode: optStr,
  photoId: optStr
})
export type MenuVariation = z.infer<typeof variationSchema>

export const menuItemSchema = z.object({
  id: z.string(),
  name: str,
  price: num,
  categoryId: optStr,
  sku: optStr,
  barcode: optStr,
  // Older mains send none, here and on variations and extras.
  photoId: optStr,
  isActive: flag,
  deletedAt: optStr,
  productType: optStr,
  variablePrice: flag,
  soldByWeight: flag,
  locationIds: list(z.string()),
  variations: list(variationSchema),
  modifiers: list(modifierLinkSchema)
})
export type MenuItem = z.infer<typeof menuItemSchema>

export const categorySchema = z.object({
  id: z.string(),
  name: str,
  isActive: z.unknown().optional()
})
export type Category = z.infer<typeof categorySchema>

/** An area of the floor (the tables screen lists areas in the order arranged on the main POS). */
export const areaSchema = z.object({ id: z.string(), name: str })
export type Area = z.infer<typeof areaSchema>

export const tableSchema = z.object({
  id: z.string(),
  name: str,
  seats: nullableNum,
  isActive: flag,
  areaId: optStr,
  areaName: optStr
})
export type Table = z.infer<typeof tableSchema>

export const paymentMethodSchema = z.object({
  code: z.string(),
  label: optStr,
  isEnabled: flag
})
export type PaymentMethod = z.infer<typeof paymentMethodSchema>

export const orderModifierSchema = z.object({
  id: optStr,
  modifierId: optStr,
  price: num,
  name: optStr
})
export const orderItemSchema = z.object({
  id: z.string(),
  itemId: optStr,
  variationId: optStr,
  quantity: num,
  /** How much of it was already printed for the kitchen or the bar. */
  sentQuantity: num,
  unitPrice: num,
  total: num,
  name: optStr,
  variationName: optStr,
  soldByWeight: flag,
  isActive: flag,
  notes: optStr,
  trackInventory: flag,
  modifiers: list(orderModifierSchema)
})
export type OrderItem = z.infer<typeof orderItemSchema>

/** How far the kitchen is with an order. Null while no kitchen screen touched it, and from a main older than version 9. */
const stageCounts = { pending: num, preparing: num, ready: num, delivered: num }
export const kitchenStateSchema = z
  .object({ status: str, ...stageCounts, /** The same of each line. */ lines: list(z.object({ orderItemId: z.string(), ...stageCounts })) })
  .nullish()
  .transform((v) => v ?? null)
export type KitchenState = z.infer<typeof kitchenStateSchema>

export const orderSchema = z.object({
  id: z.string(),
  locationId: optStr,
  tableId: optStr,
  shiftId: optStr,
  status: str,
  subtotal: num,
  tax: num,
  discount: num,
  total: num,
  createdAt: optStr,
  updatedAt: optStr,
  kitchen: kitchenStateSchema,
  items: list(orderItemSchema),
  payments: list(z.object({ id: optStr, method: optStr, amount: num }))
})
export type Order = z.infer<typeof orderSchema>

/** `GET /display/pos-state`: the location's active orders (light), the open shift and what it has sold. */
export const posStateSchema = z.object({
  orders: list(
    z.object({
      id: z.string(),
      tableId: optStr,
      status: str,
      total: num,
      tableName: optStr,
      itemCount: num,
      createdAt: optStr,
      updatedAt: optStr,
      kitchen: kitchenStateSchema
    })
  ),
  shift: z.object({ id: z.string(), status: optStr, openedAt: optStr }).nullish(),
  // Older mains send none of the three below.
  currency: optStr,
  posType: optStr,
  sales: z
    .object({
      count: num,
      total: num,
      recent: list(z.object({ id: z.string(), total: num, itemCount: num, paidAt: optStr, methods: optStr }))
    })
    .nullish()
})
export type PosState = z.infer<typeof posStateSchema>
export type ActiveOrder = PosState['orders'][number]

/** What is left of a product here. None when nothing was ever received. */
export const stockLeftSchema = z.object({ quantity: num, minStock: nullableNum }).nullish()
export type StockLeft = z.infer<typeof stockLeftSchema>

export const findByCodeSchema = z
  .object({
    item: menuItemSchema.nullish(),
    variation: variationSchema.nullish()
  })
  .nullish()

/** `item:checkPrice`: what the customer pays (tax included) for a scanned code or a typed search. */
export const priceCheckResultSchema = z.object({
  id: z.string(),
  name: str,
  price: num,
  soldByWeight: flag,
  variablePrice: flag,
  options: list(z.object({ id: z.string(), name: str, price: num }))
})
export type PriceCheckResult = z.infer<typeof priceCheckResultSchema>
export const priceCheckSchema = z.object({ exact: flag, taxAdded: flag, results: list(priceCheckResultSchema) })
export type PriceCheckAnswer = z.infer<typeof priceCheckSchema>

/** Someone of the team, as a locked device may show them. */
export const personSchema = z.object({ id: z.string(), name: z.string(), role: z.string() })
export type Person = z.infer<typeof personSchema>
