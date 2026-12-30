import { z } from 'zod'
import { flag, list, nullableNum, num, optStr, str } from '../../shared/api/schema.ts'

/**
 * The `report` query (mmPosWeb api/report.gql.js REPORT_QUERY) in full: the dashboard and the Reports page
 * read the same answer. Every field is tolerant (nulls → 0 / '' / []), see shared/api/schema.ts.
 */
const totals = z.object({
  totalOrders: num,
  paidOrders: num,
  pendingOrders: num,
  canceledOrders: num,
  grossSales: num,
  discounts: num,
  tax: num,
  netSales: num,
  averageTicket: num,
  largestTicket: num
})

const emptyProfit = {
  itemRevenue: 0,
  totalCost: 0,
  grossProfit: 0,
  marginPct: 0,
  hasCost: false,
  unitsWithoutCost: 0,
  costedSalesPct: 100,
  drawerExpenses: 0,
  drawerExpenseCount: 0,
  netProfit: 0
}

const hourRow = z.object({ hour: num, label: str, orderCount: num, netSales: num })

export const reportSchema = z.object({
  range: z
    .object({ preset: str, groupBy: str, startDate: optStr, endDate: optStr })
    .nullish()
    .transform((r) => r ?? { preset: '', groupBy: '', startDate: null, endDate: null }),
  totals,
  profit: z
    .object({
      itemRevenue: num,
      totalCost: num,
      grossProfit: num,
      marginPct: num,
      hasCost: flag,
      unitsWithoutCost: num,
      // Share of item revenue that has a cost; older servers omit it (= everything costed).
      costedSalesPct: z.union([z.number(), z.string()]).nullish().transform((v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? 100 : Number(v))),
      drawerExpenses: num,
      drawerExpenseCount: num,
      netProfit: num
    })
    .nullish()
    .transform((p) => p ?? emptyProfit),
  comparison: z
    .object({ netSalesChange: num, orderCountChange: num, averageTicketChange: num, grossProfitChange: num, netProfitChange: num })
    .nullish()
    .transform((c) => c ?? null),
  drawerExpenses: z
    .object({
      total: num,
      count: num,
      items: list(z.object({ id: str, amount: num, note: str, createdAt: optStr, shiftId: optStr, userName: str, locationName: str }))
    })
    .nullish()
    .transform((d) => d ?? { total: 0, count: 0, items: [] }),
  paymentMethods: list(z.object({ method: str, orderCount: num, total: num })),
  salesTrend: list(z.object({ bucket: str, orderCount: num, netSales: num, averageTicket: num })),
  topItems: list(
    z.object({
      itemId: str,
      variationId: optStr,
      name: str,
      categoryName: str,
      quantity: num,
      netSales: num,
      averagePrice: num,
      itemRevenue: num,
      totalCost: num,
      grossProfit: num,
      marginPct: num,
      hasCost: flag
    })
  ),
  categorySales: list(z.object({ id: str, name: str, orderCount: num, quantity: num, netSales: num })),
  orderStatuses: list(z.object({ status: str, count: num, total: num })),
  hourlySales: list(hourRow),
  staffSales: list(z.object({ id: str, name: str, role: str, orderCount: num, netSales: num, averageTicket: num })),
  tableSales: list(z.object({ id: str, name: str, area: str, orderCount: num, netSales: num, averageTicket: num })),
  locationSales: list(z.object({ id: str, name: str, orderCount: num, netSales: num, averageTicket: num })),
  shiftSales: list(
    z.object({
      id: str,
      status: str,
      openedAt: optStr,
      closedAt: optStr,
      userName: str,
      locationName: str,
      totalOrders: num,
      paidOrders: num,
      netSales: num,
      averageTicket: num,
      cashSales: num,
      cardSales: num,
      walletSales: num,
      otherSales: num,
      openingCash: num,
      closingCash: nullableNum,
      difference: num,
      expenses: num
    })
  ),
  cancellations: z
    .object({
      count: num,
      amount: num,
      byUser: list(z.object({ id: str, name: str, count: num, total: num })),
      orders: list(z.object({ id: str, canceledAt: optStr, total: num, reason: optStr, canceledByName: str, userName: str, tableName: str }))
    })
    .nullish()
    .transform((c) => c ?? { count: 0, amount: 0, byUser: [], orders: [] }),
  inventory: z
    .object({
      trackedItems: num,
      stockUnits: num,
      lowStockCount: num,
      inventoryValue: num,
      lowStock: list(z.object({ id: str, name: str, locationName: str, quantity: num, minStock: num })),
      reorderPriority: list(
        z.object({ id: str, name: str, locationName: str, quantity: num, soldQty: num, velocityPerDay: num, daysRemaining: nullableNum })
      ),
      deadStock: list(z.object({ id: str, name: str, locationName: str, quantity: num, value: num }))
    })
    .nullish()
    .transform((i) => i ?? { trackedItems: 0, stockUnits: 0, lowStockCount: 0, inventoryValue: 0, lowStock: [], reorderPriority: [], deadStock: [] }),
  catalog: z
    .object({ activeItems: num, activeCategories: num, activeUsers: num, activeLocations: num })
    .nullish()
    .transform((c) => c ?? { activeItems: 0, activeCategories: 0, activeUsers: 0, activeLocations: 0 })
})
export type Report = z.infer<typeof reportSchema>
export const reportResponseSchema = z.object({ report: reportSchema })

const paceSeries = list(hourRow)
/** `dayPace`: today / yesterday / same weekday last week, hour by hour. */
export const dayPaceSchema = z.object({
  dayPace: z.object({
    date: str,
    lastWeekDate: str,
    currentHour: num,
    today: paceSeries,
    yesterday: paceSeries,
    lastWeek: paceSeries
  })
})
export type DayPace = z.infer<typeof dayPaceSchema>['dayPace']

export const orderLineSchema = z.object({
  id: str,
  itemId: optStr,
  variationId: optStr,
  name: str,
  variationName: optStr,
  modifiers: list(z.object({ id: str, name: str, action: optStr, price: num })),
  quantity: num,
  unitPrice: num,
  subtotal: num,
  total: num,
  isActive: flag,
  deletedAt: optStr
})

export const feedOrderSchema = z.object({
  id: z.string(),
  status: str,
  discount: num,
  total: num,
  reportedAt: optStr,
  createdAt: optStr,
  tableName: str,
  userName: str,
  paymentMethods: list(z.string()),
  items: list(orderLineSchema)
})
export type FeedOrder = z.infer<typeof feedOrderSchema>
/** `recentOrders` (light version used by the live feed). */
export const todayOrdersSchema = z.object({ recentOrders: z.object({ items: list(feedOrderSchema), total: num }) })

/** `recentOrders` with audit logs (the Reports page's expandable order). */
export const auditLogSchema = z.object({
  id: str,
  action: str,
  entityType: optStr,
  entityId: optStr,
  summary: optStr,
  userName: optStr,
  userRole: optStr,
  createdAt: optStr,
  diff: z.record(z.string(), z.unknown()).nullish().transform((d) => d ?? {}),
  metadata: z.record(z.string(), z.unknown()).nullish().transform((m) => m ?? {})
})
export type AuditLog = z.infer<typeof auditLogSchema>

export const reportOrderSchema = feedOrderSchema.extend({ auditLogs: list(auditLogSchema) })
export type ReportOrder = z.infer<typeof reportOrderSchema>
export const recentOrdersResponseSchema = z.object({
  recentOrders: z.object({ items: list(reportOrderSchema), total: num, page: num, limit: num, pages: num })
})

export const productRowSchema = z.object({
  itemId: str,
  variationId: optStr,
  name: str,
  categoryName: str,
  quantity: num,
  netSales: num,
  averagePrice: num,
  itemRevenue: num,
  totalCost: num,
  grossProfit: num,
  marginPct: num,
  hasCost: flag
})
export type ProductRow = z.infer<typeof productRowSchema>
export const productsResponseSchema = z.object({
  products: z.object({ items: list(productRowSchema), total: num, page: num, limit: num, pages: num })
})
