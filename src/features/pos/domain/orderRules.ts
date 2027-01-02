// Port of the Electron POS order rules (mmPosApp renderer pos/restaurant/services/orderService.js,
// pos/retail/services/retailService.js, PaymentModal.jsx). Pure: tested with node --test.
// Who may do what comes from the main (shared/lan/staffPermissions.ts).

import { cents } from '../../../shared/format/cents.ts'

/** Once the bill was requested, only who may edit billed orders still changes the lines. */
export const areItemsLocked = (status: string, mayEditBilled: boolean): boolean => status === 'BILLING' && !mayEditBilled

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

/** Tables on hold, the last one touched first (the desktop's "Pending orders"). */
export const heldTables = <T extends ActiveOrderLike & { updatedAt: string | null }>(orders: readonly T[]): T[] =>
  orders.filter((o) => o.tableId && o.status === 'SERVED').sort((a, b) => String(b.updatedAt ?? '').localeCompare(String(a.updatedAt ?? '')))

/** How people call an order: its number, or the end of its id while it has none (the desktop's). */
export const orderNumber = (order: { id: string; displayNumber?: string | null }): string => order.displayNumber ?? order.id.slice(-6).toUpperCase()

/** Something put on hold on purpose, or left halfway on another device? */
export const isUnfinished = (order: { status: string }): boolean => order.status !== 'SERVED'

/** Units on an order; a weighed line counts as the kilos it has, so it is rounded to grams (the desktop's). */
export const unitCount = (lines: readonly { isActive: boolean; quantity: number }[]): number =>
  Math.round(lines.reduce((n, line) => n + (line.isActive ? line.quantity : 0), 0) * 1000) / 1000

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

/** How much of a line was already printed for the kitchen or the bar; null when nothing was (desktop: `kitchenSent`). */
export function kitchenSent(line: { quantity: number; sentQuantity: number }): { sent: number; total: number; complete: boolean } | null {
  const sent = Math.min(line.sentQuantity, line.quantity)
  return sent > 0 ? { sent, total: line.quantity, complete: sent >= line.quantity } : null
}

export type KitchenStage = 'ready' | 'preparing' | 'pending' | 'delivered'
/** The stages of the kitchen, the most urgent for the waiter first. */
const KITCHEN_STAGES: readonly KitchenStage[] = ['ready', 'preparing', 'pending', 'delivered']

/** How many products of an order (or of one line) are in each stage, without the empty ones (the desktop's `kitchenStages`). */
export const kitchenStages = (progress: Record<KitchenStage, number> | null | undefined): { stage: KitchenStage; count: number }[] =>
  progress ? KITCHEN_STAGES.map((stage) => ({ stage, count: progress[stage] })).filter(({ count }) => count > 0) : []
