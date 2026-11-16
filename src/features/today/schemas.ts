import { z } from 'zod'
import { flag, list, num, str } from '../../shared/api/schema.ts'

const totals = z.object({
  totalOrders: num,
  paidOrders: num,
  pendingOrders: num,
  canceledOrders: num,
  grossSales: num,
  discounts: num,
  tax: num,
  netSales: num,
  averageTicket: num
})

/** report:getSummary — only the parts the mobile overview shows. */
export const summarySchema = z.object({
  totals,
  profit: z
    .object({ grossProfit: num, hasCost: flag, drawerExpenses: num, drawerExpenseCount: num })
    .nullish()
    .transform((p) => p ?? { grossProfit: 0, hasCost: false, drawerExpenses: 0, drawerExpenseCount: 0 }),
  comparison: z
    .object({
      netSalesChange: num,
      orderCountChange: num,
      averageTicketChange: num,
      grossProfitChange: num,
      previous: totals.partial().nullish()
    })
    .nullish()
    .transform((c) => c ?? null),
  paymentMethods: list(z.object({ method: str, orderCount: num, total: num })),
  topItems: list(z.object({ name: str, quantity: num, netSales: num })),
  hourlySales: list(z.object({ hour: num, label: str, orderCount: num, netSales: num })),
  staffSales: list(z.object({ id: str, name: str, orderCount: num, netSales: num })),
  inventory: z
    .object({ lowStockCount: num })
    .nullish()
    .transform((i) => i ?? { lowStockCount: 0 }),
  cancellations: z
    .object({ count: num, amount: num })
    .nullish()
    .transform((c) => c ?? { count: 0, amount: 0 })
})
export type Summary = z.infer<typeof summarySchema>
