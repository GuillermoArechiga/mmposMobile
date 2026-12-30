import { AppError } from '../../../shared/api/errors.ts'
import { gql } from '../../../shared/api/gql.ts'
import {
  cancelOrderResponseSchema,
  ordersResponseSchema,
  shiftSummarySchema,
  type OrdersPage,
  type ShiftSummary
} from '../schemas.ts'

const ORDER_FIELDS = `
  id businessId locationId userId shiftId status subtotal tax discount total notes createdAt updatedAt paidAt
  canceledAt cancelReason canceledById paymentMethod
  restaurantTable { id name }
  items { id itemId variationId name variationName modifiers { id name action price } quantity soldByWeight unitPrice cost subtotal total notes isActive }
  payments { id method amount }
`

const ORDERS = `
  query Orders($locationId: ID, $page: Int, $limit: Int, $startDate: String, $endDate: String, $timezone: String) {
    orders(locationId: $locationId, page: $page, limit: $limit, startDate: $startDate, endDate: $endDate, timezone: $timezone) {
      groups {
        shiftId
        shift { id status openedAt closedAt locationId openedBy openingCash closingCash difference }
        locationName
        total
        orders { ${ORDER_FIELDS} }
      }
      totalGroups totalOrders page limit pages
    }
  }
`

const CANCEL = `
  mutation CancelOrder($id: ID!, $reason: String) {
    cancelOrder(id: $id, reason: $reason) { success message order { id status cancelReason } }
  }
`

const SHIFT_SUMMARY = `
  query ShiftSummary($id: ID!) {
    shiftSummary(id: $id) {
      shiftId status openedAt closedAt locationName openedBy orderCount paidOrderCount
      sales { total discount discountCount averageTicket }
      payments { method amount }
      paymentsTotal
      cash { openingCash cashSales expenses expectedCash countedCash difference }
      expenses { id amount note createdAt userName }
      canceled { count total }
      removed { count total }
      topProducts { name quantity total }
    }
  }
`

export const ORDERS_PAGE_SIZE = 10

export type DateRange = { startDate: string; endDate: string }

export const orderService = {
  async list(input: { locationId: string | null; page: number; range: DateRange; timezone: string }): Promise<OrdersPage> {
    const { range } = input
    const variables = {
      locationId: input.locationId ?? undefined,
      page: input.page,
      limit: ORDERS_PAGE_SIZE,
      ...(range.startDate ? { startDate: range.startDate, endDate: range.endDate || range.startDate, timezone: input.timezone } : {})
    }
    return (await gql.request(ORDERS, variables, { schema: ordersResponseSchema })).orders
  },

  async cancel(id: string, reason: string | null): Promise<void> {
    const { cancelOrder } = await gql.request(CANCEL, { id, reason: reason ?? undefined }, { schema: cancelOrderResponseSchema })
    if (!cancelOrder.success) throw new AppError('VALIDATION', cancelOrder.message ?? 'failed', cancelOrder.message ?? 'failed')
  },

  async shiftSummary(id: string): Promise<ShiftSummary> {
    return (await gql.request(SHIFT_SUMMARY, { id }, { schema: shiftSummarySchema })).shiftSummary
  }
}
