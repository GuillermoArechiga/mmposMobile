// COPY of mmPosApp/src/main/db/services/kitchen/orderState.js (npm run engine). Do not edit here.
import { linesOf, lastReadyAt, lineProgress } from './lines.js'
import { trackingOn } from './tracking.js'

/**
 * What a till says about an order's kitchen: null with the tracking off or while no kitchen screen has touched it,
 * else how many products are in each stage, in all and of each line. `status` is what matters most
 * now: READY as soon as something waits to be taken to the customer, even if the rest is still being prepared.
 */
export function kitchenStateOf(orderId) {
  if (!trackingOn()) return null
  const lines = linesOf(orderId)
  if (!lines.some((line) => line.startedQuantity > 0 || line.readyQuantity > 0)) return null
  const each = lines.map((line) => ({ orderItemId: line.id, ...lineProgress(line) }))
  const sum = (stage) => each.reduce((total, line) => total + line[stage], 0)
  const counts = {
    pending: sum('pending'),
    preparing: sum('preparing'),
    ready: sum('ready'),
    delivered: sum('delivered')
  }
  return {
    status: counts.ready
      ? 'READY'
      : counts.preparing
        ? 'IN_PROGRESS'
        : counts.pending
          ? 'PENDING'
          : 'DELIVERED',
    ...counts,
    readyAt: counts.ready ? lastReadyAt(lines) : null,
    lines: each
  }
}
