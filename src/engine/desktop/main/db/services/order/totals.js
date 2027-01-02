// COPY of mmPosApp/src/main/db/services/order/totals.js (npm run engine). Do not edit here.
import { roleMay } from '../permission.service.js'
import { db } from '../../../../../platform/database.js'
import { now, nextVersion } from '../serviceUtils.js'
import { calcItemAmounts, getTaxConfig } from '../saleAmounts.js'
import { withOrderLock } from '../orderLock.js'
import { queueOrderSync } from './orderSync.js'

/** What an order adds up to, discount included. */
export const orderTotals = {
  // What a paid or canceled order says it sold is history: a later tax or discount change does not rewrite it.
  async recalculate(orderId) {
    const status = db.get(`SELECT status FROM "order" WHERE id = ? LIMIT 1`, [orderId])?.status
    if (['PAID', 'COMPLETED', 'CANCELED'].includes(status)) return

    const tax = this._getTaxConfig(orderId)
    const ts = now()

    const items = await db.all(
      `SELECT * FROM order_item WHERE orderId = ? AND isActive = 1 AND deletedAt IS NULL`,
      [orderId]
    )

    let subtotal = 0
    let total = 0

    for (const item of items) {
      const modifiersTotal = await this.getOrderItemModifiersTotal(item.id)
      const amounts = this._calcItemAmounts(item.unitPrice, item.quantity, modifiersTotal, tax)

      if (
        Math.abs(amounts.subtotal - Number(item.subtotal)) > 0.001 ||
        Math.abs(amounts.total - Number(item.total)) > 0.001
      ) {
        await db.run(
          `UPDATE order_item SET subtotal = ?, total = ?, taxRate = ?, updatedAt = ?, version = ? WHERE id = ?`,
          [amounts.subtotal, amounts.total, tax.taxRate, ts, nextVersion(item.version), item.id]
        )
      }

      subtotal += amounts.subtotal
      total += amounts.total
    }

    const existing = db.get(`SELECT version, discount FROM "order" WHERE id = ? LIMIT 1`, [orderId])
    const discount = Math.max(0, Number(existing?.discount ?? 0))
    // The lines keep their fractions; what the order asks for is to the cent, so reports add up to what was paid.
    const cents = (amount) => Math.round(amount * 100) / 100
    const taxAmount = cents(cents(total) - cents(subtotal))

    await db.run(
      `UPDATE "order" SET subtotal = ?, tax = ?, total = ?, updatedAt = ?, version = ? WHERE id = ?`,
      [
        cents(subtotal),
        taxAmount,
        cents(Math.max(0, total - discount)),
        now(),
        nextVersion(existing?.version ?? 0),
        orderId
      ]
    )
  },

  async applyDiscount(data) {
    return withOrderLock(data.orderId, () => this._applyDiscountImpl(data))
  },

  async _applyDiscountImpl({ orderId, discount, userRole, userId }) {
    if (!roleMay(userRole, 'discount')) throw new Error('insufficientPermissions')

    const existing = await this.getById(orderId)
    if (!existing) throw new Error('Order not found')
    this._guardClosedOrder(orderId)

    const discountAmount = Math.max(0, Number(discount ?? 0))
    if (discountAmount > Number(existing.discount ?? 0)) {
      this._assertStillCoversPayments(orderId, { discount: discountAmount })
    }
    const ts = now()
    await db.run(`UPDATE "order" SET discount = ?, updatedAt = ?, version = ? WHERE id = ?`, [
      discountAmount,
      ts,
      nextVersion(existing.version),
      orderId
    ])

    await this.recalculate(orderId)
    const updated = await this.getById(orderId)
    this.logOrderAudit({
      orderId,
      userId,
      userRole,
      action: 'DISCOUNT_APPLIED',
      entityType: 'ORDER',
      entityId: orderId,
      summary: discountAmount > 0 ? 'Discount applied' : 'Discount removed',
      before: this._snapshotOrder(existing),
      after: this._snapshotOrder(updated),
      metadata: { discount: discountAmount }
    })
    this._logAdjustmentIfBilling(orderId, userId, 'APPLY_DISCOUNT', { discount: discountAmount })
    queueOrderSync(updated)
    return updated
  },

  _getTaxConfig(orderId) {
    const order = db.get(`SELECT locationId FROM "order" WHERE id = ? LIMIT 1`, [orderId])
    return getTaxConfig(order?.locationId)
  },

  _calcItemAmounts(unitPrice, quantity, modifiersTotal, tax) {
    return calcItemAmounts(unitPrice, quantity, modifiersTotal, tax)
  }
}
