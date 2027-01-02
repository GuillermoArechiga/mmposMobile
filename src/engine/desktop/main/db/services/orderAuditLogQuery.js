// COPY of mmPosApp/src/main/db/services/orderAuditLogQuery.js (npm run engine). Do not edit here.
import { db } from '../../../../platform/database.js'

const toNumber = (value) => Number(value ?? 0)
const roundMoney = (value) => Math.round((toNumber(value) + Number.EPSILON) * 100) / 100

const parseJsonObject = (value, fallback = {}) => {
  if (!value) return fallback
  try {
    return JSON.parse(value)
  } catch {
    return fallback
  }
}

// ORDER_ITEM audit rows only record the order's total *before* the change —
// recalculate() runs after logOrderAudit(), so there's no "after" total to
// snapshot yet. Backfill it by looking ahead to the next entry's recorded
// "before" (or the order's current total if this was the last change).
function normalizeAuditOrderTotals(auditByOrder, currentTotalByOrder) {
  for (const [orderId, rows] of auditByOrder.entries()) {
    const chronological = [...rows].sort(
      (a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0)
    )

    for (let index = 0; index < chronological.length; index += 1) {
      const row = chronological[index]
      const orderTotal = row.metadata?.orderTotal
      if (!orderTotal || row.entityType !== 'ORDER_ITEM') continue

      const nextTotalBefore = chronological
        .slice(index + 1)
        .map((entry) => entry.metadata?.orderTotal?.before)
        .find((value) => value !== null && value !== undefined)

      row.metadata.orderTotal = {
        before: orderTotal.before ?? null,
        after: roundMoney(nextTotalBefore ?? currentTotalByOrder.get(orderId) ?? orderTotal.after)
      }
    }
  }
}

/** Who did it and where, next to each audit row (`oal`), and the tables they come from. */
export const AUDIT_NAMES = `u.name AS userName,
        u.lastName AS userLastName,
        l.name AS locationName,
        rt.name AS tableName`

export const AUDIT_FROM = `FROM order_audit_log oal
      LEFT JOIN "user" u ON u.id = oal.userId
      LEFT JOIN location l ON l.id = oal.locationId
      LEFT JOIN restaurant_table rt ON rt.id = oal.tableId`

/** An audit row as the screens read it. */
export const readAuditRow = (row) => ({
  ...row,
  userName: `${row.userName ?? ''} ${row.userLastName ?? ''}`.trim() || 'System',
  locationName: row.locationName ?? '-',
  tableName: row.tableName ?? '-',
  before: parseJsonObject(row.beforeJson, null),
  after: parseJsonObject(row.afterJson, null),
  diff: parseJsonObject(row.diffJson),
  metadata: parseJsonObject(row.metadata)
})

// Fetches order_audit_log entries for the given order ids, hydrated with
// user/location/table names and parsed before/after/diff/metadata JSON.
// Shared between report.service.js (Recent Orders) and shift.service.js
// (per-shift order list) so both show the exact same audit trail per order.
export async function getOrderAuditLogsByOrderId(orderIds = []) {
  const auditByOrder = new Map()
  if (!orderIds.length) return auditByOrder

  const placeholders = orderIds.map(() => '?').join(', ')

  const orderRows = await db.all(
    `SELECT id, total FROM "order" WHERE id IN (${placeholders})`,
    orderIds
  )
  const currentTotalByOrder = new Map(orderRows.map((row) => [row.id, roundMoney(row.total)]))

  const auditRows = await db.all(
    `
    SELECT
      oal.id,
      oal.orderId,
      oal.userId,
      oal.userRole,
      oal.action,
      oal.entityType,
      oal.entityId,
      oal.summary,
      oal.beforeJson,
      oal.afterJson,
      oal.diffJson,
      oal.metadata,
      oal.createdAt,
      ${AUDIT_NAMES}
    ${AUDIT_FROM}
    WHERE oal.orderId IN (${placeholders})
    ORDER BY datetime(oal.createdAt) DESC
    `,
    orderIds
  )

  for (const row of auditRows) {
    const rows = auditByOrder.get(row.orderId) ?? []
    rows.push(readAuditRow(row))
    auditByOrder.set(row.orderId, rows)
  }

  normalizeAuditOrderTotals(auditByOrder, currentTotalByOrder)

  return auditByOrder
}
