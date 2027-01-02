// COPY of mmPosApp/src/main/lib/localNetwork/posState.js (npm run engine). Do not edit here.
import { db } from '../../../../platform/database.js'
import { kitchenStateOf } from '../../db/services/kitchen.service.js'

const POS_ACTIVE_STATUSES = ['PENDING', 'IN_PROGRESS', 'SERVED', 'BILLING']

// ── DB queries ───────────────────────────────────────────────────────────────

export function getActiveLocationId() {
  try {
    return db.get(`SELECT locationId FROM device LIMIT 1`)?.locationId ?? null
  } catch {
    return null
  }
}

function buildInClause(values) {
  return values.map(() => '?').join(', ')
}

const RECENT_SALES_LIMIT = 20

/**
 * What the shift has sold: the money taken (payments of orders not canceled, as the shift page adds it up), how many
 * orders are paid, and the latest of them. A retail sale is paid on the spot, so it never shows as an active order.
 */
function queryShiftSales(shiftId) {
  const taken = db.get(
    `SELECT COALESCE(SUM(p.amount), 0) AS total
     FROM order_payment p
     JOIN "order" o ON o.id = p.orderId
     WHERE o.shiftId = ? AND o.status != 'CANCELED' AND o.deletedAt IS NULL AND p.deletedAt IS NULL`,
    [shiftId]
  )
  const paid = db.get(
    `SELECT COUNT(*) AS count FROM "order"
     WHERE shiftId = ? AND status IN ('PAID', 'COMPLETED') AND deletedAt IS NULL`,
    [shiftId]
  )
  const recent = db.all(
    `SELECT o.id, o.total, COALESCE(o.paidAt, o.updatedAt) AS paidAt,
            (SELECT COUNT(*) FROM order_item oi WHERE oi.orderId = o.id AND oi.isActive = 1) AS itemCount,
            (SELECT GROUP_CONCAT(DISTINCT p.method) FROM order_payment p
              WHERE p.orderId = o.id AND p.deletedAt IS NULL) AS methods
     FROM "order" o
     WHERE o.shiftId = ? AND o.status IN ('PAID', 'COMPLETED') AND o.deletedAt IS NULL
     ORDER BY COALESCE(o.paidAt, o.updatedAt) DESC
     LIMIT ${RECENT_SALES_LIMIT}`,
    [shiftId]
  )
  return {
    count: Number(paid?.count ?? 0),
    total: Math.round(Number(taken?.total ?? 0) * 100) / 100,
    recent
  }
}

/** This device's POS type and its business's currency, so a display formats money like the till does. */
export function queryPosProfile() {
  const row = db.get(
    `SELECT d.posType, b.currency, b.language
     FROM device d
     LEFT JOIN business b ON b.id = d.businessId
     LIMIT 1`
  )
  return {
    posType: row?.posType ?? null,
    currency: row?.currency ?? null,
    language: row?.language ?? null
  }
}

export function queryPosState() {
  const locationId = getActiveLocationId()
  const statuses = POS_ACTIVE_STATUSES
  const inClause = buildInClause(statuses)

  const params = locationId ? [...statuses, locationId] : [...statuses]
  const locationFilter = locationId ? 'AND o.locationId = ?' : ''

  const orders = db.all(
    `SELECT o.id, o.tableId, o.status, o.subtotal, o.tax, o.total, o.discount,
            o.createdAt, o.updatedAt,
            t.name AS tableName,
            (SELECT COUNT(*) FROM order_item oi WHERE oi.orderId = o.id AND oi.isActive = 1) AS itemCount
     FROM "order" o
     LEFT JOIN restaurant_table t ON t.id = o.tableId
     WHERE o.status IN (${inClause})
       AND o.deletedAt IS NULL
       ${locationFilter}
     ORDER BY o.createdAt ASC`,
    params
  )

  const shiftParams = locationId ? [locationId] : []
  const shiftFilter = locationId ? 'AND s.locationId = ?' : ''
  // openingCash lives on shift_cash_session (one row per shift), not on shift.
  const shift = db.get(
    `SELECT s.id, s.locationId, s.status, cs.openingCash, s.openedAt, s.createdAt, s.updatedAt
     FROM shift s
     LEFT JOIN shift_cash_session cs ON cs.shiftId = s.id AND cs.deletedAt IS NULL
     WHERE s.status = 'OPEN' AND s.deletedAt IS NULL ${shiftFilter}
     ORDER BY s.openedAt DESC
     LIMIT 1`,
    shiftParams
  )

  return {
    orders: orders.map((order) => ({ ...order, kitchen: kitchenStateOf(order.id) })),
    shift: shift ?? null,
    sales: shift ? queryShiftSales(shift.id) : null,
    ...queryPosProfile(),
    timestamp: Date.now()
  }
}
