/** The desktop's rule (useActiveDeliveryOrdersStore). */

// Rappi cancels an order nobody answers after 4 to 6 minutes, so past that it would ring for something already gone.
export const ANSWER_WINDOW_MS = 6 * 60 * 1000

type Order = { deliveryStatus: string | null; createdAt: string | null }

export const isWaitingForAnswer = (order: Order): boolean => order.deliveryStatus === 'NEW'

export const shouldRing = (orders: Order[], now = Date.now()): boolean =>
  orders.some((order) => isWaitingForAnswer(order) && now - Date.parse(order.createdAt ?? '') < ANSWER_WINDOW_MS)
