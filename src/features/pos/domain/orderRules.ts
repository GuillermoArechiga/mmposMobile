// Port of the Electron POS order rules (mmPosApp renderer pos/restaurant/services/orderService.js,
// pos/retail/services/retailService.js, PaymentModal.jsx). Pure: tested with node --test.
// The main enforces roles again (D19: it knows who is unlocked); these only decide what the screen offers.

const MANAGERS = ['ADMIN', 'SUPER_ADMIN', 'MANAGER']

export const canCancelOrder = (role: string | null | undefined): boolean => MANAGERS.includes(String(role))
export const canDiscount = (role: string | null | undefined): boolean => MANAGERS.includes(String(role))

/** Once the bill was requested, only managers may still change the lines. */
export const areItemsLocked = (status: string, role: string | null | undefined): boolean => status === 'BILLING' && !MANAGERS.includes(String(role))

export const ACTIVE_STATUSES = ['PENDING', 'IN_PROGRESS', 'SERVED', 'BILLING'] as const

export type TableStatus = 'FREE' | 'OCCUPIED' | 'HOLD' | 'BILLING'

type ActiveOrderLike = {
  id: string
  tableId: string | null
  status: string
  createdAt: string | null
}

/** A table's newest active order (the one the table screen opens). */
export function isOpenOrder(order: { status: string }): boolean {
  return (ACTIVE_STATUSES as readonly string[]).includes(order.status)
}

export function orderForTable<T extends ActiveOrderLike>(orders: readonly T[], tableId: string): T | null {
  const mine = orders.filter((o) => o.tableId === tableId && (ACTIVE_STATUSES as readonly string[]).includes(o.status))
  return mine.sort((a, b) => String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? '')))[0] ?? null
}

export function tableStatus(order: { status: string } | null): TableStatus {
  if (!order) return 'FREE'
  if (order.status === 'BILLING') return 'BILLING'
  if (order.status === 'SERVED') return 'HOLD'
  return 'OCCUPIED'
}

/**
 * Retail held sales: table-less orders put on hold (SERVED), newest first. `unfinished` adds the ones the app was closed
 * in the middle of, so no sale can be left where nobody sees it.
 */
export const heldSales = <T extends ActiveOrderLike>(orders: readonly T[], { unfinished = false } = {}): T[] =>
  orders.filter((o) => !o.tableId && (o.status === 'SERVED' || (unfinished && (ACTIVE_STATUSES as readonly string[]).includes(o.status)))).sort((a, b) => String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? '')))

const cents = (n: number) => Math.round(n * 100) / 100

export const paidSoFar = (order: { payments: readonly { amount: number }[] }): number => cents(order.payments.reduce((sum, p) => sum + p.amount, 0))
export const remainingDue = (order: { total: number; payments: readonly { amount: number }[] }): number => Math.max(0, cents(order.total - paidSoFar(order)))

/** One line's total as the POS shows it: (unit price + modifiers) × quantity. */
export const lineTotal = (line: { unitPrice: number; quantity: number; modifiers: readonly { price: number }[] }): number =>
  cents((line.unitPrice + line.modifiers.reduce((s, m) => s + m.price, 0)) * line.quantity)

const BILLS = [5, 10, 20, 50, 100, 200, 500, 1000]

/** Cash shortcuts: the exact amount, then the next three round bills above it. */
export function quickCashAmounts(due: number): number[] {
  if (due <= 0) return []
  const above = BILLS.map((b) => Math.ceil(due / b) * b).filter((v) => v > due)
  return [cents(due), ...[...new Set(above)].sort((a, b) => a - b).slice(0, 3)]
}

export const changeFor = (tendered: number, due: number): number => Math.max(0, cents(tendered - due))

/** Even split: every share rounded down to cents, the last one takes the remainder (adds up exactly). */
export function evenShares(total: number, ways: number): number[] {
  if (ways < 1 || total <= 0) return []
  const share = Math.floor((total / ways) * 100) / 100
  return Array.from({ length: ways }, (_, i) => (i === ways - 1 ? cents(total - share * (ways - 1)) : share))
}

/** Cancel reasons must say something (the desktop asks for at least 5 characters). */
export const MIN_CANCEL_REASON = 5
export const isCancelReasonValid = (reason: string): boolean => reason.trim().length >= MIN_CANCEL_REASON

/** The opening-cash shortcuts on the desktop's shift pad. */
export const OPENING_CASH_SHORTCUTS = [500, 1000, 1500, 2000]
