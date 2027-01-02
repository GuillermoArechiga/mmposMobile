// COPY of mmPosApp/src/main/db/services/order/audit.js (npm run engine). Do not edit here.
import { db } from '../../../../../platform/database.js'
import { AUDIT_FROM, AUDIT_NAMES, readAuditRow } from '../orderAuditLogQuery.js'
import { now, newId } from '../serviceUtils.js'
import { notifyDisplayChange } from '../../../lib/displayChangeEmitter.js'
import { queueOrderAuditSync } from './orderSync.js'
import { serializeAuditValue, buildAuditDiff } from './auditDiff.js'

/** The record of who changed what on an order. */
export const orderAudit = {
  getAdjustments(orderId) {
    return db.all(
      `SELECT oa.*, u.name AS userName, u.lastName AS userLastName
       FROM order_adjustment oa
       LEFT JOIN "user" u ON u.id = oa.userId
       WHERE oa.orderId = ?
       ORDER BY oa.createdAt ASC`,
      [orderId]
    )
  },

  getAuditLogs({
    orderId = null,
    locationId = null,
    userId = null,
    action = null,
    startDate = null,
    endDate = null,
    limit = 200
  } = {}) {
    const clauses = []
    const params = []

    if (orderId) {
      clauses.push('oal.orderId = ?')
      params.push(orderId)
    }

    if (locationId) {
      clauses.push('oal.locationId = ?')
      params.push(locationId)
    }

    if (userId) {
      clauses.push('oal.userId = ?')
      params.push(userId)
    }

    if (action) {
      clauses.push('oal.action = ?')
      params.push(action)
    }

    if (startDate) {
      clauses.push('datetime(oal.createdAt) >= datetime(?)')
      params.push(startDate)
    }

    if (endDate) {
      clauses.push('datetime(oal.createdAt) < datetime(?)')
      params.push(endDate)
    }

    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : ''
    const safeLimit = Math.min(Math.max(Number(limit) || 200, 1), 500)

    const rows = db.all(
      `
      SELECT
        oal.*,
        ${AUDIT_NAMES}
      ${AUDIT_FROM}
      ${where}
      ORDER BY datetime(oal.createdAt) DESC
      LIMIT ?
      `,
      [...params, safeLimit]
    )

    return rows.map(readAuditRow)
  },

  logOrderAudit({
    orderId,
    userId = null,
    userRole = null,
    action,
    entityType,
    entityId = null,
    summary = null,
    before = null,
    after = null,
    metadata = null
  }) {
    if (!orderId || !action || !entityType) return null

    const order = db.get(
      `
      SELECT locationId, shiftId, tableId, userId, subtotal, tax, discount, total
      FROM "order"
      WHERE id = ?
      LIMIT 1
      `,
      [orderId]
    )
    const actorId = userId ?? order?.userId ?? null
    const id = newId()
    const ts = now()
    const diff = buildAuditDiff(before, after)
    const metadataObj = metadata && typeof metadata === 'object' ? { ...metadata } : {}
    const orderTotalBefore =
      metadataObj.orderTotalBefore ??
      (before && Object.prototype.hasOwnProperty.call(before, 'total')
        ? Number(before.total ?? 0)
        : null)
    const orderTotalAfter = metadataObj.orderTotalAfter ?? (order ? Number(order.total ?? 0) : null)

    delete metadataObj.orderTotalBefore
    delete metadataObj.orderTotalAfter
    metadataObj.orderTotal = {
      before: orderTotalBefore,
      after: orderTotalAfter
    }

    const auditLog = {
      id,
      orderId,
      userId: actorId,
      userRole,
      action,
      entityType,
      entityId,
      summary,
      beforeJson: serializeAuditValue(before),
      afterJson: serializeAuditValue(after),
      diffJson: serializeAuditValue(diff),
      metadata: serializeAuditValue(metadataObj),
      locationId: order?.locationId ?? null,
      shiftId: order?.shiftId ?? null,
      tableId: order?.tableId ?? null,
      createdAt: ts
    }

    db.run(
      `
      INSERT INTO order_audit_log (
        id, orderId, userId, userRole, action,
        entityType, entityId, summary,
        beforeJson, afterJson, diffJson, metadata,
        locationId, shiftId, tableId, createdAt
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
      [
        auditLog.id,
        auditLog.orderId,
        auditLog.userId,
        auditLog.userRole,
        auditLog.action,
        auditLog.entityType,
        auditLog.entityId,
        auditLog.summary,
        auditLog.beforeJson,
        auditLog.afterJson,
        auditLog.diffJson,
        auditLog.metadata,
        auditLog.locationId,
        auditLog.shiftId,
        auditLog.tableId,
        auditLog.createdAt
      ]
    )
    queueOrderAuditSync(auditLog)

    // Every real order mutation funnels through here — one hook covers the
    // kitchen/POS secondary displays for create/addItem/updateItem/removeItem/
    // addPayment/applyDiscount/requestBill/updateStatus/markOrderInProgress.
    notifyDisplayChange({ kind: 'both' })

    return id
  },

  _snapshotOrder(order) {
    if (!order) return null
    return {
      id: order.id,
      status: order.status,
      locationId: order.locationId ?? null,
      userId: order.userId ?? null,
      shiftId: order.shiftId ?? null,
      tableId: order.tableId ?? null,
      subtotal: Number(order.subtotal ?? 0),
      tax: Number(order.tax ?? 0),
      discount: Number(order.discount ?? 0),
      total: Number(order.total ?? 0),
      paidAt: order.paidAt ?? null,
      completedAt: order.completedAt ?? null,
      canceledAt: order.canceledAt ?? null,
      cancelReason: order.cancelReason ?? null,
      canceledById: order.canceledById ?? null
    }
  },

  _snapshotOrderItem(item) {
    if (!item) return null
    return {
      id: item.id,
      orderId: item.orderId,
      itemId: item.itemId,
      variationId: item.variationId ?? null,
      name: item.name ?? null,
      variationName: item.variationName ?? null,
      quantity: Number(item.quantity ?? 0),
      unitPrice: Number(item.unitPrice ?? 0),
      subtotal: Number(item.subtotal ?? 0),
      total: Number(item.total ?? 0),
      isActive: Number(item.isActive ?? 0),
      deletedAt: item.deletedAt ?? null,
      modifiers: item.modifiers ?? []
    }
  },

  _snapshotPayment(payment) {
    if (!payment) return null
    return {
      id: payment.id,
      orderId: payment.orderId,
      method: payment.method,
      amount: Number(payment.amount ?? 0),
      paidAt: payment.paidAt ?? null
    }
  },

  _logAdjustmentIfBilling(orderId, userId, action, details) {
    const status = db.get(`SELECT status FROM "order" WHERE id = ? LIMIT 1`, [orderId])?.status
    if (status !== 'BILLING' || !userId) return
    const id = newId()
    const ts = now()
    db.run(
      `INSERT INTO order_adjustment (id, orderId, userId, action, details, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [id, orderId, userId, action, details ? JSON.stringify(details) : null, ts, ts]
    )
  }
}
