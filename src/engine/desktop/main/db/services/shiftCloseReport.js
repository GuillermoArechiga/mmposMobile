// COPY of mmPosApp/src/main/db/services/shiftCloseReport.js (npm run engine). Do not edit here.
import { db } from '../../../../platform/database.js'

// How many best-selling products the ticket lists.
export const TOP_PRODUCTS = 5

const num = (v) => Number(v ?? 0) || 0
const fullName = (name, lastName) => `${name ?? ''} ${lastName ?? ''}`.trim()

/**
 * Extra figures for the printed shift-close ticket, on top of payments and the
 * cash count:
 *  - sales: gross, discounts, net, tax and average ticket of the PAID orders
 *  - topProducts: best sellers of the PAID orders by amount (qty + amount)
 *  - canceled: cancelled orders (that had something on them) with reason and who
 *  - removed: products taken off orders that were kept — read from the order
 *    audit log, because merging duplicate lines also deactivates rows and is
 *    not a removal
 *
 * Order numbers (#N) are numbered exactly like the shift history list.
 */
export function getShiftCloseExtras(shiftId) {
  const orders = db.all(
    `SELECT o.id, o.status, o.total, o.discount, o.tax, o.cancelReason,
            t.name AS tableName,
            cu.name AS canceledByName, cu.lastName AS canceledByLastName,
            EXISTS (
              SELECT 1 FROM order_item oi
              WHERE oi.orderId = o.id AND oi.deletedAt IS NULL AND oi.isActive = 1
            ) AS hasItems
     FROM "order" o
     LEFT JOIN restaurant_table t ON t.id = o.tableId
     LEFT JOIN "user" cu ON cu.id = o.canceledById
     WHERE o.shiftId = ? AND o.deletedAt IS NULL
     ORDER BY COALESCE(o.paidAt, o.completedAt, o.updatedAt, o.createdAt) DESC`,
    [shiftId]
  )
  const numbered = orders.map((order, index) => ({ ...order, number: orders.length - index }))

  // ── Sales (paid orders only) ────────────────────────────────────────────────
  const paid = numbered.filter((o) => o.status === 'PAID')
  const net = paid.reduce((sum, o) => sum + num(o.total), 0)
  const discounted = paid.filter((o) => num(o.discount) > 0)
  const discount = discounted.reduce((sum, o) => sum + num(o.discount), 0)
  const sales = {
    gross: net + discount,
    discount,
    discountCount: discounted.length,
    net,
    tax: paid.reduce((sum, o) => sum + num(o.tax), 0),
    paidCount: paid.length,
    averageTicket: paid.length ? net / paid.length : 0
  }

  // ── Cancelled orders ────────────────────────────────────────────────────────
  const canceledOrders = numbered
    .filter((o) => o.status === 'CANCELED' && (num(o.total) > 0 || o.hasItems))
    .map((o) => ({
      number: o.number,
      tableName: o.tableName ?? null,
      total: num(o.total),
      reason: o.cancelReason?.trim() || null,
      canceledBy: fullName(o.canceledByName, o.canceledByLastName) || null
    }))
  const canceled = {
    count: canceledOrders.length,
    total: canceledOrders.reduce((sum, o) => sum + o.total, 0),
    orders: canceledOrders
  }

  // ── Products removed from orders that were kept ─────────────────────────────
  const removedRows = db.all(
    `SELECT a.entityId,
            COALESCE(json_extract(a.beforeJson, '$.quantity'), oi.quantity, 0) AS quantity,
            COALESCE(json_extract(a.beforeJson, '$.total'), oi.total, 0) AS total,
            COALESCE(i.name, json_extract(a.beforeJson, '$.name'), '?') AS name,
            v.name AS variationName
     FROM order_audit_log a
     JOIN "order" o ON o.id = a.orderId
     LEFT JOIN order_item oi ON oi.id = a.entityId
     LEFT JOIN item i ON i.id = oi.itemId
     LEFT JOIN item_variation v ON v.id = oi.variationId
     WHERE o.shiftId = ? AND o.deletedAt IS NULL AND o.status <> 'CANCELED'
       AND a.action = 'ITEM_REMOVED'
     GROUP BY a.entityId`,
    [shiftId]
  )
  // Same product removed several times reads as one line: "3x Tortillas".
  const byProduct = new Map()
  for (const row of removedRows) {
    const name = row.variationName ? `${row.name} ${row.variationName}` : row.name
    const line = byProduct.get(name) ?? { name, quantity: 0, total: 0 }
    line.quantity += num(row.quantity)
    line.total += num(row.total)
    byProduct.set(name, line)
  }
  const removedLines = [...byProduct.values()].sort((a, b) => b.total - a.total)
  const removed = {
    count: removedRows.length,
    total: removedLines.reduce((sum, l) => sum + l.total, 0),
    lines: removedLines
  }

  // ── Best sellers (paid orders, active lines) ────────────────────────────────
  const topProducts = db
    .all(
      `SELECT i.name AS name, v.name AS variationName,
              SUM(oi.quantity) AS quantity, SUM(oi.total) AS total
       FROM order_item oi
       JOIN "order" o ON o.id = oi.orderId
       LEFT JOIN item i ON i.id = oi.itemId
       LEFT JOIN item_variation v ON v.id = oi.variationId
       WHERE o.shiftId = ? AND o.deletedAt IS NULL AND o.status = 'PAID'
         AND oi.isActive = 1 AND oi.deletedAt IS NULL
       GROUP BY oi.itemId, oi.variationId
       ORDER BY total DESC, quantity DESC
       LIMIT ?`,
      [shiftId, TOP_PRODUCTS]
    )
    .map((row) => ({
      name: row.variationName ? `${row.name ?? '?'} ${row.variationName}` : (row.name ?? '?'),
      quantity: num(row.quantity),
      total: num(row.total)
    }))

  return { sales, topProducts, canceled, removed }
}
