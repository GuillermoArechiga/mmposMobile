import { z } from 'zod'
import { flag, list, nullableNum, num, optStr, str } from '../../shared/api/schema.ts'

/** `expenseBreakEven` (mmPosWeb api/businessExpense.gql.js): how far the month goes toward covering expenses. */
export const breakEvenSchema = z.object({
  month: str,
  isCurrentMonth: flag,
  expensesTotal: num,
  fixedExpensesTotal: num,
  drawerExpensesTotal: num,
  drawerExpenseCount: num,
  revenue: num,
  grossProfit: num,
  marginPct: num,
  marginSource: str,
  breakEvenRevenue: nullableNum,
  remainingRevenue: nullableNum,
  coveredPct: num,
  profitAfterExpenses: num,
  reached: flag,
  daysInMonth: num,
  daysElapsed: num,
  daysRemaining: num,
  dailyRevenueTarget: nullableNum,
  requiredDailyRevenue: nullableNum,
  averageDailyRevenue: num,
  projectedRevenue: num,
  projectedProfit: num,
  paidOrders: num,
  averageTicket: num,
  ordersNeeded: nullableNum,
  // Only the Expenses page asks for these (the dashboard's lighter query leaves them out).
  costCoverage: num,
  avgProfitPerUnit: nullableNum,
  unitsToBreakEven: nullableNum,
  productsMissingCost: num,
  products: list(
    z.object({
      itemId: str,
      variationId: optStr,
      name: str,
      categoryName: optStr,
      units: num,
      avgPrice: num,
      unitCost: num,
      unitProfit: num,
      marginPct: num,
      profitShare: num,
      unitsToCover: nullableNum,
      hasCost: flag
    })
  )
})
export type BreakEven = z.infer<typeof breakEvenSchema>
export const breakEvenResponseSchema = z.object({ expenseBreakEven: breakEvenSchema.nullish().transform((b) => b ?? null) })

export const expenseSchema = z.object({ id: z.string(), name: str, category: str, amount: num, isActive: flag, notes: optStr, effectiveFrom: str })
export type Expense = z.infer<typeof expenseSchema>
export const expensesResponseSchema = z.object({ businessExpenses: z.object({ month: str, total: num, expenses: list(expenseSchema) }) })

export const expenseHistorySchema = z.object({
  businessExpenseHistory: list(
    z.object({ id: str, expenseId: optStr, action: str, name: str, category: str, amount: num, previousAmount: nullableNum, isActive: flag, notes: optStr, effectiveFrom: str, changedByName: optStr, createdAt: optStr })
  )
})
export type ExpenseHistoryRow = z.infer<typeof expenseHistorySchema>['businessExpenseHistory'][number]

const base = { success: z.boolean(), message: optStr }
export const expenseMutationSchema = (key: string) => z.object({ [key]: z.object(base) })
