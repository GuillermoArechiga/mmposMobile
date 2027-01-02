// COPY of mmPosApp/src/main/db/services/order/orderSync.js (npm run engine). Do not edit here.
import { db } from '../../../../../platform/database.js'
import { now } from '../serviceUtils.js'

// The outbox holds ONE row per order and every mutation replaces it (below), so
// each payload has to be a complete picture of the order on its own. getById()
// only returns live items, which used to make removals fragile: a removed item
// was only tombstoned in the payload of the very mutation that removed it, and
// any later mutation (another removal, a payment, a status change) queued
// before the sync loop ran overwrote that payload without the tombstone — the
// backend never learned the item was deleted and kept it active. Tombstones are
// therefore re-attached here, for every queue, from the local source of truth.
// Re-sending an already-applied tombstone is a no-op: the backend skips rows
// that aren't newer than what it holds.
export function withItemTombstones(order) {
  const removed = db.all(
    `SELECT * FROM order_item WHERE orderId = ? AND deletedAt IS NOT NULL ORDER BY createdAt ASC`,
    [order.id]
  )
  if (!removed?.length) return order
  const present = new Set((order.items ?? []).map((item) => item.id))
  const tombstones = removed
    .filter((item) => !present.has(item.id))
    .map((item) => ({ ...item, modifiers: [] }))
  return { ...order, items: [...(order.items ?? []), ...tombstones] }
}

export function queueOrderSync(order) {
  if (!order?.id) return
  const existing = db.get(`SELECT action FROM outbox WHERE id = ? LIMIT 1`, [order.id])
  const action = existing?.action === 'CREATE' ? 'CREATE' : (order._outboxAction ?? 'UPDATE')
  const json = JSON.stringify(withItemTombstones(order))
  // Use the order id as the outbox id so repeated mutations replace the aggregate.
  // If the order was created offline, keep CREATE until the backend accepts it.
  db.run(
    `INSERT INTO outbox (id, tableName, action, payload, retries, createdAt)
     VALUES (?, 'order', ?, ?, 0, ?)
     ON CONFLICT(id) DO UPDATE SET action=excluded.action, payload=excluded.payload, retries=0, createdAt=excluded.createdAt`,
    [order.id, action, json, now()]
  )
}

export function queueOrderAuditSync(auditLog) {
  if (!auditLog?.id) return
  db.run(
    `INSERT INTO outbox (id, tableName, action, payload, retries, createdAt)
     VALUES (?, 'order_audit_log', 'CREATE', ?, 0, ?)
     ON CONFLICT(id) DO NOTHING`,
    [auditLog.id, JSON.stringify(auditLog), now()]
  )
}
