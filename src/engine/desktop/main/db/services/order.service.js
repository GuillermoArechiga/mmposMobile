// COPY of mmPosApp/src/main/db/services/order.service.js (npm run engine). Do not edit here.
import { orderReading } from './order/reading.js'
import { orderCreating } from './order/creating.js'
import { orderLines } from './order/lines.js'
import { orderPayments } from './order/payments.js'
import { orderTotals } from './order/totals.js'
import { orderAudit } from './order/audit.js'
import { orderStatus } from './order/status.js'
import { orderSplit } from './order/splitting.js'

/** Orders: each part of the job is in its own file under order/. */
export class OrderService {}

Object.assign(
  OrderService.prototype,
  orderReading,
  orderCreating,
  orderLines,
  orderPayments,
  orderTotals,
  orderAudit,
  orderStatus,
  orderSplit
)
