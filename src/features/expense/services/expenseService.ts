import { AppError } from '../../../shared/api/errors.ts'
import { gql } from '../../../shared/api/gql.ts'
import { timezone } from '../../dashboard/services/dashboardService.ts'
import {
  breakEvenResponseSchema,
  expenseHistorySchema,
  expenseMutationSchema,
  expensesResponseSchema,
  type BreakEven,
  type Expense,
  type ExpenseHistoryRow
} from '../schemas.ts'

const EXPENSE_FIELDS = 'id name category amount isActive notes effectiveFrom'
const EXPENSES = `query BusinessExpenses($month: String, $timezone: String) { businessExpenses(month: $month, timezone: $timezone) { month total expenses { ${EXPENSE_FIELDS} } } }`
const BREAK_EVEN = `
  query ExpenseBreakEven($month: String, $timezone: String) {
    expenseBreakEven(month: $month, timezone: $timezone) {
      month isCurrentMonth expensesTotal fixedExpensesTotal drawerExpensesTotal drawerExpenseCount revenue grossProfit marginPct
      marginSource breakEvenRevenue remainingRevenue coveredPct profitAfterExpenses reached daysInMonth daysElapsed daysRemaining
      dailyRevenueTarget requiredDailyRevenue averageDailyRevenue projectedRevenue projectedProfit paidOrders averageTicket ordersNeeded
      costCoverage avgProfitPerUnit unitsToBreakEven productsMissingCost
      products { itemId variationId name categoryName units avgPrice unitCost unitProfit marginPct profitShare unitsToCover hasCost }
    }
  }
`
const HISTORY = `
  query BusinessExpenseHistory($expenseId: ID) {
    businessExpenseHistory(expenseId: $expenseId) { id expenseId action name category amount previousAmount isActive notes effectiveFrom changedByName createdAt }
  }
`
const CREATE = `mutation CreateBusinessExpense($input: CreateBusinessExpenseInput!) { createBusinessExpense(input: $input) { success message } }`
const UPDATE = `mutation UpdateBusinessExpense($input: UpdateBusinessExpenseInput!) { updateBusinessExpense(input: $input) { success message } }`
const DELETE = `mutation DeleteBusinessExpense($id: ID!, $effectiveFrom: String) { deleteBusinessExpense(id: $id, effectiveFrom: $effectiveFrom) { success message } }`

function ensure(result: { success: boolean; message: string | null }): void {
  if (!result.success) throw new AppError('VALIDATION', result.message ?? 'failed', result.message ?? 'failed')
}

export type MonthData = { month: string; total: number; expenses: Expense[]; breakEven: BreakEven | null }

export const expenseService = {
  async month(month: string): Promise<MonthData> {
    const vars = { month, timezone: timezone() }
    const [list, be] = await Promise.all([
      gql.request(EXPENSES, vars, { schema: expensesResponseSchema }),
      gql.request(BREAK_EVEN, vars, { schema: breakEvenResponseSchema })
    ])
    return { month, total: list.businessExpenses.total, expenses: list.businessExpenses.expenses, breakEven: be.expenseBreakEven }
  },
  async history(expenseId?: string): Promise<ExpenseHistoryRow[]> {
    return (await gql.request(HISTORY, { expenseId }, { schema: expenseHistorySchema })).businessExpenseHistory
  },
  async create(input: Record<string, unknown>): Promise<void> {
    ensure((await gql.request(CREATE, { input }, { schema: expenseMutationSchema('createBusinessExpense') })).createBusinessExpense)
  },
  async update(input: Record<string, unknown>): Promise<void> {
    ensure((await gql.request(UPDATE, { input }, { schema: expenseMutationSchema('updateBusinessExpense') })).updateBusinessExpense)
  },
  async remove(id: string, effectiveFrom: string): Promise<void> {
    ensure((await gql.request(DELETE, { id, effectiveFrom }, { schema: expenseMutationSchema('deleteBusinessExpense') })).deleteBusinessExpense)
  }
}
