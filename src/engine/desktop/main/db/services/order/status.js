// COPY of mmPosApp/src/main/db/services/order/status.js (npm run engine). Do not edit here.
import { roleMay } from '../permission.service.js'
import { db } from '../../../../../platform/database.js'
import { now, nextVersion } from '../serviceUtils.js'
import { withOrderLock } from '../orderLock.js'
import { inventoryService } from './shared.js'
import { queueOrderSync } from './orderSync.js'

/** Where an order is, and what that allows. */
export const orderStatus = {
  async markOrderInProgress(orderId, userId = null, userRole = null) {
    const order = await db.get(`SELECT status, version FROM "order" WHERE id = ?`, [orderId])
    if (!order || !['PENDING', 'SERVED'].includes(order.status)) return

    await db.run(`UPDATE "order" SET status = ?, updatedAt = ?, version = ? WHERE id = ?`, [
      'IN_PROGRESS',
      now(),
      nextVersion(order.version),
      orderId
    ])

    const updated = await db.get(`SELECT * FROM "order" WHERE id = ?`, [orderId])
    this.logOrderAudit({
      orderId,
      userId,
      userRole,
      action: 'ORDER_STATUS_CHANGED',
      entityType: 'ORDER',
      entityId: orderId,
      summary: `Order status changed from ${order.status} to IN_PROGRESS`,
      before: { status: order.status },
      after: { status: updated.status },
      metadata: { source: 'markOrderInProgress' }
    })
  },

  async requestBill({ orderId, userId, userRole }) {
    const existing = await this.getById(orderId)
    if (!existing) throw new Error('Order not found')

    const BILLABLE = ['PENDING', 'IN_PROGRESS', 'SERVED']
    if (!BILLABLE.includes(existing.status)) {
      throw new Error('Order cannot be moved to billing in its current state')
    }

    const ts = now()
    await db.run(`UPDATE "order" SET status = 'BILLING', updatedAt = ?, version = ? WHERE id = ?`, [
      ts,
      nextVersion(existing.version),
      orderId
    ])

    const updated = await this.getById(orderId)
    this.logOrderAudit({
      orderId,
      userId,
      userRole,
      action: 'BILL_REQUESTED',
      entityType: 'ORDER',
      entityId: orderId,
      summary: 'Bill requested',
      before: this._snapshotOrder(existing),
      after: this._snapshotOrder(updated)
    })
    queueOrderSync(updated)
    return updated
  },

  // Items can't change once an order is settled: payments are capped at the
  // total at pay time, so a late edit (e.g. a double-tap right after charging)
  // leaves total > payments and the reports disagree on how much was sold.
  // A canceled order already gave its stock back, so another device that still
  // shows it must not charge it, add to it or bring it back.
  _guardClosedOrder(orderId) {
    const status = db.get(`SELECT status FROM "order" WHERE id = ? LIMIT 1`, [orderId])?.status
    if (status === 'PAID' || status === 'COMPLETED') {
      throw new Error('Order is already paid and can no longer be modified.')
    }
    if (status === 'CANCELED') {
      throw new Error('Order was canceled and can no longer be charged or modified.')
    }
  },

  _guardBillingOrder(orderId, userRole) {
    const status = db.get(`SELECT status FROM "order" WHERE id = ? LIMIT 1`, [orderId])?.status
    if (status !== 'BILLING') return
    if (!roleMay(userRole, 'editBilled')) {
      throw new Error('Order is locked for billing. Only managers or admins can modify it.')
    }
  },

  _ensureCancelColumns() {
    try {
      if (!db.get(`SELECT 1 FROM pragma_table_info('order') WHERE name = 'cancelReason'`)) {
        db.run(`ALTER TABLE "order" ADD COLUMN cancelReason TEXT`)
      }
    } catch {
      // column may already exist
    }
    try {
      if (!db.get(`SELECT 1 FROM pragma_table_info('order') WHERE name = 'canceledById'`)) {
        db.run(`ALTER TABLE "order" ADD COLUMN canceledById TEXT`)
      }
    } catch {
      // column may already exist
    }
  },

  async updateStatus(data) {
    return withOrderLock(data.orderId, () => this._updateStatusImpl(data))
  },

  /**
   * Cancels an open order that has no products and no payments, on the system's own account (the shift is closing).
   * Checked under the order's lock, so a product added meanwhile keeps the order. Returns whether it was canceled.
   */
  async cancelIfEmpty(orderId) {
    return withOrderLock(orderId, async () => {
      const order = await this.getById(orderId)
      if (!order || !['PENDING', 'IN_PROGRESS', 'SERVED', 'BILLING'].includes(order.status)) {
        return false
      }
      if (order.items?.length || order.payments?.length) return false
      await this._updateStatusImpl({ orderId, status: 'CANCELED' }, { automatic: true })
      return true
    })
  },

  // `automatic` is never taken from a caller's data: only the app itself may cancel without a manager.
  async _updateStatusImpl(
    { orderId, status, cancelReason, canceledById, cancellerRole, userId, userRole },
    { automatic = false } = {}
  ) {
    this._ensureCancelColumns()

    const existing = await this.getById(orderId)
    if (!existing) throw new Error('Order not found')

    if (status === 'CANCELED') {
      if (!automatic && !roleMay(cancellerRole, 'cancelOrder')) {
        throw new Error('Insufficient permissions to cancel orders')
      }
      if (existing.status === 'PAID' || existing.status === 'COMPLETED') {
        throw new Error('Cannot cancel a paid order')
      }
    } else {
      this._guardClosedOrder(orderId)
      // Only a payment closes an order: no screen or phone asks for these.
      if (status === 'PAID' || status === 'COMPLETED') {
        throw new Error('Only a payment can close an order')
      }
    }

    const ts = now()
    const timestampMap = { COMPLETED: 'completedAt', CANCELED: 'canceledAt' }
    const tsField = timestampMap[status]

    let sql = `UPDATE "order" SET status = ?`
    const params = [status]

    if (tsField) {
      sql += `, ${tsField} = ?`
      params.push(ts)
    }
    if (status === 'CANCELED') {
      if (cancelReason != null) {
        sql += `, cancelReason = ?`
        params.push(cancelReason)
      }
      if (canceledById != null) {
        sql += `, canceledById = ?`
        params.push(canceledById)
      }
    }

    sql += `, updatedAt = ?, version = ? WHERE id = ?`
    params.push(ts, nextVersion(existing.version), orderId)

    await db.run(sql, params)

    if (status === 'CANCELED') {
      inventoryService.restoreOrder(orderId, { userId: userId ?? canceledById ?? null })
    }

    const statusOrder = await this.getById(orderId)
    const actorId = userId ?? canceledById ?? null
    const actorRole = userRole ?? cancellerRole ?? null
    // Pressing "Cocina" again sets the same status: nothing happened worth a line in the history.
    if (existing.status !== status) {
      this.logOrderAudit({
        orderId,
        userId: actorId,
        userRole: actorRole,
        action: status === 'CANCELED' ? 'ORDER_CANCELED' : 'ORDER_STATUS_CHANGED',
        entityType: 'ORDER',
        entityId: orderId,
        summary:
          status === 'CANCELED'
            ? 'Order canceled'
            : `Order status changed from ${existing.status} to ${status}`,
        before: this._snapshotOrder(existing),
        after: this._snapshotOrder(statusOrder),
        metadata: { cancelReason: cancelReason ?? null, canceledById: canceledById ?? null }
      })
    }
    queueOrderSync(statusOrder)
    return statusOrder
  }
}
