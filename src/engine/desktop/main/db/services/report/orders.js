// COPY of mmPosApp/src/main/db/services/report/orders.js (npm run engine). Do not edit here.
import { db } from '../../../../../platform/database.js'
import { getOrderAuditLogsByOrderId } from '../orderAuditLogQuery.js'
import { ORDER_DATE } from './sql.js'
import { toNumber, normalizeLimit, roundMoney, pageOf } from './values.js'

/** Orders, one by one. */
export const reportOrders = {
  // Canceled orders in the range: per-user aggregation plus the individual
  // orders with their cancellation reason. Attribution prefers canceledById
  // and falls back to the order's owner for older records.
  async getCancellations(range, locationId) {
    const whereByUser = this.orderWhere({ range, locationId })
    const byUserRows = await db.all(
      `
      SELECT
        COALESCE(cb.id, u.id) AS id,
        MIN(COALESCE(cb.name, u.name)) AS firstName,
        MIN(COALESCE(cb.lastName, u.lastName)) AS lastName,
        COUNT(*) AS count,
        COALESCE(SUM(o.total), 0) AS total
      FROM "order" o
      LEFT JOIN "user" cb ON cb.id = o.canceledById
      LEFT JOIN "user" u ON u.id = o.userId
      WHERE ${whereByUser.sql}
        AND o.status = 'CANCELED'
      GROUP BY COALESCE(cb.id, u.id)
      ORDER BY count DESC, total DESC
      `,
      whereByUser.params
    )

    const whereOrders = this.orderWhere({ range, locationId })
    const orderRows = await db.all(
      `
      SELECT
        o.id,
        COALESCE(o.canceledAt, o.updatedAt) AS canceledAt,
        o.total,
        o.cancelReason AS reason,
        cb.name AS canceledByFirst,
        cb.lastName AS canceledByLast,
        u.name AS userFirst,
        u.lastName AS userLast,
        t.name AS tableName
      FROM "order" o
      LEFT JOIN "user" cb ON cb.id = o.canceledById
      LEFT JOIN "user" u ON u.id = o.userId
      LEFT JOIN restaurant_table t ON t.id = o.tableId
      WHERE ${whereOrders.sql}
        AND o.status = 'CANCELED'
      ORDER BY datetime(COALESCE(o.canceledAt, o.updatedAt)) DESC
      `,
      whereOrders.params
    )

    const byUser = byUserRows.map((row) => ({
      id: row.id,
      name: `${row.firstName ?? ''} ${row.lastName ?? ''}`.trim() || 'Unknown',
      count: toNumber(row.count),
      total: roundMoney(row.total)
    }))

    return {
      count: byUser.reduce((sum, row) => sum + row.count, 0),
      amount: roundMoney(byUser.reduce((sum, row) => sum + row.total, 0)),
      byUser,
      orders: orderRows.map((row) => {
        const canceledByName = `${row.canceledByFirst ?? ''} ${row.canceledByLast ?? ''}`.trim()
        const userName = `${row.userFirst ?? ''} ${row.userLast ?? ''}`.trim()
        return {
          id: row.id,
          canceledAt: row.canceledAt ?? null,
          total: roundMoney(row.total),
          reason: row.reason || null,
          canceledByName: canceledByName || userName || 'Unknown',
          userName: userName || 'Unknown',
          tableName: row.tableName ?? null
        }
      })
    }
  },

  async getRecentOrders(range, locationId, limit, offset = 0) {
    const where = this.orderWhere({ range, locationId })
    const rows = await db.all(
      `
      SELECT
        o.id,
        o.status,
        o.subtotal,
        o.tax,
        o.discount,
        o.total,
        ${ORDER_DATE} AS reportedAt,
        o.createdAt AS createdAt,
        l.name AS locationName,
        t.name AS tableName,
        u.name AS userName,
        u.lastName AS userLastName,
        COALESCE(SUM(op.amount), 0) AS paidAmount,
        GROUP_CONCAT(DISTINCT op.method) AS paymentMethods
      FROM "order" o
      LEFT JOIN location l ON l.id = o.locationId
      LEFT JOIN restaurant_table t ON t.id = o.tableId
      LEFT JOIN "user" u ON u.id = o.userId
      LEFT JOIN order_payment op ON op.orderId = o.id AND op.deletedAt IS NULL
      WHERE ${where.sql}
      GROUP BY o.id
      ORDER BY datetime(o.createdAt) DESC, o.id DESC
      LIMIT ? OFFSET ?
      `,
      [...where.params, limit, offset]
    )

    const orderIds = rows.map((row) => row.id)
    const orderDetails = await this.getRecentOrderDetails(orderIds)

    return rows.map((row) => ({
      id: row.id,
      status: row.status,
      subtotal: roundMoney(row.subtotal),
      tax: roundMoney(row.tax),
      discount: roundMoney(row.discount),
      total: roundMoney(row.total),
      reportedAt: row.reportedAt,
      createdAt: row.createdAt,
      locationName: row.locationName ?? '-',
      tableName: row.tableName ?? '-',
      userName: `${row.userName ?? ''} ${row.userLastName ?? ''}`.trim() || 'Unknown user',
      paidAmount: roundMoney(row.paidAmount),
      paymentMethods: row.paymentMethods ? row.paymentMethods.split(',') : [],
      items: orderDetails.itemsByOrder.get(row.id) ?? [],
      auditLogs: orderDetails.auditByOrder.get(row.id) ?? []
    }))
  },

  async getRecentOrderDetails(orderIds = []) {
    const itemsByOrder = new Map()

    if (!orderIds.length) {
      return { itemsByOrder, auditByOrder: new Map() }
    }

    const placeholders = orderIds.map(() => '?').join(', ')
    const itemRows = await db.all(
      `
      SELECT
        oi.id,
        oi.orderId,
        oi.itemId,
        oi.variationId,
        oi.quantity,
        oi.unitPrice,
        oi.subtotal,
        oi.total,
        oi.isActive,
        oi.deletedAt,
        i.name AS name,
        iv.name AS variationName
      FROM order_item oi
      LEFT JOIN item i ON i.id = oi.itemId
      LEFT JOIN item_variation iv ON iv.id = oi.variationId
      WHERE oi.orderId IN (${placeholders})
      ORDER BY datetime(oi.createdAt) ASC
      `,
      orderIds
    )

    const extras = Map.groupBy(
      await db.all(
        `
        SELECT oim.id, oim.orderItemId, oim.action, oim.price, m.name
        FROM order_item_modifier oim
        JOIN order_item oi ON oi.id = oim.orderItemId
        LEFT JOIN modifier m ON m.id = oim.modifierId
        WHERE oi.orderId IN (${placeholders}) AND oim.deletedAt IS NULL
        ORDER BY datetime(oim.createdAt) ASC
        `,
        orderIds
      ),
      (row) => row.orderItemId
    )

    for (const row of itemRows) {
      const rows = itemsByOrder.get(row.orderId) ?? []
      rows.push({
        id: row.id,
        itemId: row.itemId,
        variationId: row.variationId,
        name: row.name ?? 'Unknown item',
        variationName: row.variationName ?? null,
        modifiers: (extras.get(row.id) ?? []).map((extra) => ({
          id: extra.id,
          name: extra.name ?? '',
          action: extra.action,
          price: roundMoney(extra.price)
        })),
        quantity: toNumber(row.quantity),
        unitPrice: roundMoney(row.unitPrice),
        subtotal: roundMoney(row.subtotal),
        total: roundMoney(row.total),
        isActive: toNumber(row.isActive),
        deletedAt: row.deletedAt ?? null
      })
      itemsByOrder.set(row.orderId, rows)
    }

    const auditByOrder = await getOrderAuditLogsByOrderId(orderIds)

    return { itemsByOrder, auditByOrder }
  },

  // Paginated order list for the report's "recent orders" table — kept
  // separate from getSummary() so paging through sales doesn't re-run the
  // ~15 other parallel KPI/trend queries on every page click.
  async getOrders(filters = {}) {
    const range = this.resolveRange(filters)
    const locationId = filters.locationId || null
    const pageSize = normalizeLimit(filters.pageSize, 30, 200)
    const page = Math.max(1, Math.floor(Number(filters.page)) || 1)

    const where = this.orderWhere({ range, locationId })
    const countRow = await db.get(
      `SELECT COUNT(*) AS total FROM "order" o WHERE ${where.sql}`,
      where.params
    )
    const { total, totalPages, safePage, offset } = pageOf(countRow, page, pageSize)

    const items = await this.getRecentOrders(range, locationId, pageSize, offset)

    return { items, total, page: safePage, pageSize, totalPages }
  }
}
