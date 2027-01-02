// COPY of mmPosApp/src/main/db/services/order/payments.js (npm run engine). Do not edit here.
import { db } from '../../../../../platform/database.js'
import { now, nextVersion, newId } from '../serviceUtils.js'
import { withOrderLock } from '../orderLock.js'
import { queueOrderSync } from './orderSync.js'
import { HALF_CENT } from './shared.js'

/** Taking payments. */
export const orderPayments = {
  // Locked so a cancel and a charge sent at once from two devices cannot both go through.
  async addPayment(data) {
    return withOrderLock(data.orderId, () => this._addPaymentImpl(data))
  },

  async _addPaymentImpl({ orderId, method, amount, userId, userRole }) {
    const order = await this.getById(orderId)
    if (!order) throw new Error('Order not found')
    this._guardClosedOrder(orderId)

    // Cap at the remaining unpaid balance so cash received from the customer
    // is never stored as the charge amount.
    const alreadyPaid = order.payments.reduce((sum, p) => sum + Number(p.amount), 0)
    const remaining = Math.max(0, Number(order.total) - alreadyPaid)
    const safeAmount = Math.min(Number(amount ?? 0), remaining)

    const id = newId()
    const ts = now()

    await db.run(
      `
      INSERT INTO order_payment (id, orderId, method, amount, version, createdAt, updatedAt)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `,
      [id, orderId, method, safeAmount, 1, ts, ts]
    )

    await this.checkIfPaid(orderId)
    const paidOrder = await this.getById(orderId)
    const payment = paidOrder.payments.find((p) => p.id === id)
    this.logOrderAudit({
      orderId,
      userId,
      userRole,
      action: 'PAYMENT_ADDED',
      entityType: 'ORDER_PAYMENT',
      entityId: id,
      summary: `Payment added: ${safeAmount.toFixed(2)} (${method})`,
      before: this._snapshotOrder(order),
      after: this._snapshotOrder(paidOrder),
      metadata: { payment: this._snapshotPayment(payment), requestedAmount: amount, safeAmount }
    })
    queueOrderSync(paidOrder)
    return paidOrder
  },

  async checkIfPaid(orderId) {
    const order = await this.getById(orderId)
    const paid = order.payments.reduce((sum, p) => sum + p.amount, 0)

    // A total can carry fractions of a cent (19.90 + 16% = 23.084) that nobody can pay.
    if (Number(order.total) - paid <= HALF_CENT) {
      const ts = now()
      await db.run(
        `UPDATE "order" SET status = 'PAID', paidAt = ?, updatedAt = ?, version = ? WHERE id = ?`,
        [ts, ts, nextVersion(order.version), orderId]
      )
    }
  },

  // There is no refund in the app, so no change may leave an order asking for less than was already paid on it.
  _assertStillCoversPayments(orderId, { lineId = null, lineTotal = 0, discount } = {}) {
    const paid = db.get(
      `SELECT SUM(amount) AS paid FROM order_payment WHERE orderId = ? AND deletedAt IS NULL`,
      [orderId]
    )?.paid
    if (!paid) return

    const rest = db.get(
      `SELECT SUM(total) AS total FROM order_item
       WHERE orderId = ? AND isActive = 1 AND deletedAt IS NULL AND id IS NOT ?`,
      [orderId, lineId]
    )?.total
    const off =
      discount ?? db.get(`SELECT discount FROM "order" WHERE id = ?`, [orderId])?.discount ?? 0
    const total = Math.max(0, Number(rest ?? 0) + lineTotal - Number(off))
    if (paid - Math.round(total * 100) / 100 > HALF_CENT) {
      throw new Error('The total cannot be less than what was already paid')
    }
  }
}
