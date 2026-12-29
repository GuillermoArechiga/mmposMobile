import type { PastShift } from '../schemas.ts'

/** What was counted against what should have been there (the desktop's cashCountOf): what the shift saved when it closed wins. */
export function cashCountOf(shift: Pick<PastShift, 'status' | 'cashSession' | 'totals' | 'expenses'>) {
  const drawer = shift.cashSession
  const opening = drawer?.openingCash ?? 0
  const cashSales = drawer?.cashSales ?? shift.totals.cash
  const expenses = shift.expenses.total || (drawer?.withdrawals ?? 0)
  const expected = drawer?.expectedCash ?? opening + cashSales - expenses
  const counted = shift.status === 'OPEN' ? null : (drawer?.closingCash ?? null)
  return {
    opening,
    cashSales,
    expenses,
    expected,
    counted,
    difference: counted === null ? null : (drawer?.difference ?? counted - expected)
  }
}
export type CashCount = ReturnType<typeof cashCountOf>

/** Under this it is rounding, not money. */
const BALANCED = 0.005
export const countResult = (difference: number): 'exact' | 'short' | 'over' => (Math.abs(difference) < BALANCED ? 'exact' : difference < 0 ? 'short' : 'over')

/** The start and the end of a day (YYYY-MM-DD) on this device's clock. */
export function dayBounds(day: string): { from: string; to: string } {
  const [year, month, date] = day.split('-').map(Number)
  return {
    from: new Date(year, month - 1, date).toISOString(),
    to: new Date(year, month - 1, date + 1).toISOString()
  }
}
