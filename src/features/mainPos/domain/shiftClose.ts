import { cents } from '../../../shared/format/cents.ts'

/** The drawer at the end of a shift (the desktop's Shift.jsx). The engine works it out again when closing. */

type Drawer = { openingCash: number; cashSales: number; expenses: number }

export const expectedCash = ({ openingCash, cashSales, expenses }: Drawer): number => cents(openingCash + cashSales - expenses)

export type Difference = { kind: 'exact' | 'short' | 'over'; amount: number }

export function cashDifference(counted: number, expected: number): Difference {
  const amount = cents(counted - expected)
  return { kind: amount === 0 ? 'exact' : amount < 0 ? 'short' : 'over', amount: Math.abs(amount) }
}

/** Only who wrote an expense down, or an administrator, may remove it. */
export const canRemoveExpense = (expense: { userId: string | null }, staff: { id: string; role: string } | null): boolean =>
  staff !== null && (expense.userId === staff.id || staff.role === 'ADMIN' || staff.role === 'SUPER_ADMIN')

/** The desktop's limit: a barcode scanned into the amount is always more than this. */
export const MAX_EXPENSE = 99_999
export const isExpenseAmount = (amount: number | null): amount is number => amount !== null && amount > 0 && amount <= MAX_EXPENSE

export const EXPENSE_NOTES = ['supplier', 'ice', 'supplies', 'transport', 'cleaning'] as const
