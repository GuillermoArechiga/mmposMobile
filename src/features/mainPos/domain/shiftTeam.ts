import type { ShiftOrder, ShiftStaff } from '../schemas.ts'

export const fullName = (person: { name?: string | null; lastName?: string | null } | null | undefined): string => [person?.name, person?.lastName].filter(Boolean).join(' ').trim()
export const sellerOf = (order: Pick<ShiftOrder, 'userName' | 'userLastName'>): string => fullName({ name: order.userName, lastName: order.userLastName })

/** What each one has handled in the shift. Orders carry the seller's name, not their id. */
export function handledBy(member: Pick<ShiftStaff, 'name' | 'lastName'>, orders: readonly Pick<ShiftOrder, 'status' | 'userName' | 'userLastName' | 'paidAmount'>[]) {
  const name = fullName(member).toLowerCase()
  const mine = orders.filter((order) => order.status !== 'CANCELED' && sellerOf(order).toLowerCase() === name)
  return { count: mine.length, sold: mine.reduce((sum, order) => sum + order.paidAmount, 0) }
}

/** Still being sold: it stops the shift from closing and may be canceled from there. */
export const isUnfinished = (order: { status: string }): boolean => ['PENDING', 'IN_PROGRESS', 'SERVED'].includes(order.status)
