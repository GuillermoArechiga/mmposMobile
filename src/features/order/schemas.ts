import { z } from 'zod'
import { flag, list, nullableNum, num, optStr, str } from '../../shared/api/schema.ts'

/** The `orders` query groups (mmPosWeb api/order.gql.js): orders grouped by shift, newest first. */
export const orderItemSchema = z.object({
  id: str,
  itemId: optStr,
  variationId: optStr,
  name: optStr,
  variationName: optStr,
  modifiers: list(z.object({ id: str, name: str, action: optStr, price: num })),
  quantity: num,
  soldByWeight: flag,
  unitPrice: num,
  subtotal: num,
  total: num,
  notes: optStr,
  isActive: flag
})

export const orderSchema = z.object({
  id: z.string(),
  locationId: optStr,
  shiftId: optStr,
  status: str,
  subtotal: num,
  tax: num,
  discount: num,
  total: num,
  notes: optStr,
  createdAt: optStr,
  paidAt: optStr,
  canceledAt: optStr,
  cancelReason: optStr,
  paymentMethod: optStr,
  restaurantTable: z
    .object({ id: str, name: str })
    .nullish()
    .transform((t) => t ?? null),
  items: list(orderItemSchema),
  payments: list(z.object({ id: str, method: str, amount: num }))
})
export type Order = z.infer<typeof orderSchema>

export const shiftGroupSchema = z.object({
  shiftId: optStr,
  shift: z
    .object({
      id: str,
      status: str,
      openedAt: optStr,
      closedAt: optStr,
      locationId: optStr,
      openedBy: optStr,
      openingCash: nullableNum,
      closingCash: nullableNum,
      difference: nullableNum
    })
    .nullish()
    .transform((s) => s ?? null),
  locationName: optStr,
  total: num,
  orders: list(orderSchema)
})
export type ShiftGroup = z.infer<typeof shiftGroupSchema>

export const ordersResponseSchema = z.object({
  orders: z.object({
    groups: list(shiftGroupSchema),
    totalGroups: num,
    totalOrders: num,
    page: num,
    limit: num,
    pages: num
  })
})
export type OrdersPage = z.infer<typeof ordersResponseSchema>['orders']

export const cancelOrderResponseSchema = z.object({
  cancelOrder: z.object({ success: z.boolean(), message: optStr })
})

/** `shiftSummary`: one shift in detail (the same figures as the POS shift-close ticket). */
export const shiftSummarySchema = z.object({
  shiftSummary: z.object({
    shiftId: str,
    status: str,
    openedAt: optStr,
    closedAt: optStr,
    locationName: optStr,
    openedBy: optStr,
    orderCount: num,
    paidOrderCount: num,
    sales: z.object({ total: num, discount: num, discountCount: num, averageTicket: num }),
    payments: list(z.object({ method: str, amount: num })),
    paymentsTotal: num,
    cash: z.object({
      openingCash: num,
      cashSales: num,
      expenses: num,
      expectedCash: num,
      countedCash: nullableNum,
      difference: nullableNum
    }),
    expenses: list(z.object({ id: str, amount: num, note: optStr, createdAt: optStr, userName: optStr })),
    canceled: z.object({ count: num, total: num }),
    removed: z.object({ count: num, total: num }),
    topProducts: list(z.object({ name: str, quantity: num, total: num }))
  })
})
export type ShiftSummary = z.infer<typeof shiftSummarySchema>['shiftSummary']
