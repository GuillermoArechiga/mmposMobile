// COPY of mmPosApp/src/main/db/services/shift/shared.js (npm run engine). Do not edit here.
import { ShiftExpenseService } from '../shiftExpense.service.js'
import { OrderService } from '../order.service.js'

export const shiftExpenses = new ShiftExpenseService()
export const orderService = new OrderService()

export const OPEN_STATUSES = `('PENDING', 'IN_PROGRESS', 'SERVED', 'BILLING')`
// An order that has something on it: a product, or money already received.
export const HAS_CONTENT = `(
  EXISTS (SELECT 1 FROM order_item oi WHERE oi.orderId = "order".id AND oi.isActive = 1 AND oi.deletedAt IS NULL)
  OR EXISTS (SELECT 1 FROM order_payment op WHERE op.orderId = "order".id AND op.deletedAt IS NULL)
)`
