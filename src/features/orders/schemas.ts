import { z } from 'zod'
import { flag, list, num, optStr, page, str } from '../../shared/api/schema.ts'

export const orderLineSchema = z.object({
  id: str,
  name: str,
  variationName: optStr,
  quantity: num,
  unitPrice: num,
  total: num,
  isActive: flag.transform((v) => v),
  deletedAt: optStr
})

/** One row of report:getOrders. */
export const orderSchema = z.object({
  id: z.string(),
  status: str,
  subtotal: num,
  tax: num,
  discount: num,
  total: num,
  reportedAt: optStr,
  createdAt: optStr,
  locationName: str,
  tableName: optStr,
  userName: str,
  paidAmount: num,
  paymentMethods: list(z.string()),
  items: list(orderLineSchema)
})
export type Order = z.infer<typeof orderSchema>
export type OrderLine = z.infer<typeof orderLineSchema>

export const ordersPageSchema = page(orderSchema)
export type OrdersPage = z.infer<typeof ordersPageSchema>
