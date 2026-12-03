/** Below a cent the drawer is balanced (float noise from the POS maths). */
export const BALANCED = 0.005

export type CashResult = 'open' | 'notCounted' | 'balanced' | 'short' | 'over'

/** How the cash count of a shift came out: the same verdict the POS prints. */
export function cashResult(shift: { status: string; closingCash: number | null; difference: number | null }): CashResult {
  if (shift.status !== 'CLOSED') return 'open'
  if (shift.closingCash === null || shift.difference === null) return 'notCounted'
  if (Math.abs(shift.difference) < BALANCED) return 'balanced'
  return shift.difference < 0 ? 'short' : 'over'
}

export const CASH_RESULT_TONE = {
  open: 'info',
  notCounted: 'neutral',
  balanced: 'success',
  short: 'error',
  over: 'warning'
} as const

// Payment methods in a stable order; Cash and Card are always shown.
const METHOD_ORDER = ['CASH', 'CARD', 'WALLET', 'ONLINE', 'OTHER']

export function paymentRows(payments: readonly { method: string; amount: number }[] = []): { method: string; amount: number }[] {
  const byMethod = new Map(payments.map((p) => [p.method, Number(p.amount ?? 0)]))
  const known = METHOD_ORDER.filter((m) => m === 'CASH' || m === 'CARD' || (byMethod.get(m) ?? 0) > 0)
  const unknown = [...byMethod.keys()].filter((m) => !METHOD_ORDER.includes(m))
  return [...known, ...unknown].map((method) => ({ method, amount: byMethod.get(method) ?? 0 }))
}
