import { z } from 'zod'
import { flag, list, nullableNum, num, str } from '../../shared/api/schema.ts'

const totals = z.object({
  totalOrders: num,
  paidOrders: num,
  canceledOrders: num,
  grossSales: num,
  discounts: num,
  tax: num,
  netSales: num,
  averageTicket: num,
  largestTicket: num
})

/** report:getSummary with everything the web's Reports page shows (the overview uses a lighter parse of the same answer). */
export const reportSchema = z.object({
  totals,
  profit: z
    .object({ grossProfit: num, marginPct: num, hasCost: flag, drawerExpenses: num, netProfit: num })
    .nullish()
    .transform((p) => p ?? { grossProfit: 0, marginPct: 0, hasCost: false, drawerExpenses: 0, netProfit: 0 }),
  comparison: z
    .object({ netSalesChange: num, orderCountChange: num, averageTicketChange: num, grossProfitChange: num })
    .nullish()
    .transform((c) => c ?? null),
  paymentMethods: list(z.object({ method: str, orderCount: num, total: num })),
  salesTrend: list(z.object({ bucket: str, orderCount: num, netSales: num })),
  topItems: list(
    z.object({ name: str, categoryName: str, quantity: num, netSales: num, grossProfit: nullableNum, marginPct: nullableNum, hasCost: flag })
  ),
  categorySales: list(z.object({ id: str, name: str, quantity: num, netSales: num })),
  locationSales: list(z.object({ id: str, name: str, orderCount: num, netSales: num, averageTicket: num })),
  staffSales: list(z.object({ id: str, name: str, orderCount: num, netSales: num, averageTicket: num })),
  inventory: z
    .object({
      trackedItems: num,
      stockUnits: num,
      lowStockCount: num,
      inventoryValue: num,
      reorderPriority: list(z.object({ id: str, name: str, locationName: str, quantity: num, daysRemaining: nullableNum })),
      deadStock: list(z.object({ id: str, name: str, quantity: num, value: num }))
    })
    .nullish()
    .transform((i) => i ?? { trackedItems: 0, stockUnits: 0, lowStockCount: 0, inventoryValue: 0, reorderPriority: [], deadStock: [] }),
  cancellations: z
    .object({ count: num, amount: num })
    .nullish()
    .transform((c) => c ?? { count: 0, amount: 0 })
})
export type Report = z.infer<typeof reportSchema>
