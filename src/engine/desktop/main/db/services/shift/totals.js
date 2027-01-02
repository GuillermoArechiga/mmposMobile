// COPY of mmPosApp/src/main/db/services/shift/totals.js (npm run engine). Do not edit here.
import { db } from '../../../../../platform/database.js'
import { getOrderAuditLogsByOrderId } from '../orderAuditLogQuery.js'
import { shiftExpenses } from './shared.js'

/** What a shift sold, and with what. */
export const shiftTotals = {
  async getPaymentTotals(shiftId) {
    if (!shiftId) {
      return {
        cash: 0,
        card: 0,
        wallet: 0,
        other: 0,
        total: 0,
        byMethod: {},
        orderCount: 0,
        paidOrderCount: 0
      }
    }

    const payments = await db.all(
      `
      SELECT op.method, COALESCE(SUM(op.amount), 0) AS total
      FROM order_payment op
      INNER JOIN "order" o ON o.id = op.orderId
      WHERE o.shiftId = ?
        AND o.status != 'CANCELED'
        AND o.deletedAt IS NULL
        AND op.deletedAt IS NULL
      GROUP BY op.method
      `,
      [shiftId]
    )

    const orderStats = await db.get(
      `
      SELECT
        COUNT(*) AS orderCount,
        SUM(CASE WHEN status = 'PAID' THEN 1 ELSE 0 END) AS paidOrderCount
      FROM "order"
      WHERE shiftId = ?
        AND status != 'CANCELED'
        AND deletedAt IS NULL
      `,
      [shiftId]
    )

    const totals = {
      cash: 0,
      card: 0,
      wallet: 0,
      other: 0,
      total: 0,
      // Amount per payment method code (CASH, CARD, WALLET, ONLINE, OTHER...),
      // so the UI can show one card per configured method.
      byMethod: {},
      orderCount: Number(orderStats?.orderCount ?? 0),
      paidOrderCount: Number(orderStats?.paidOrderCount ?? 0)
    }

    for (const payment of payments) {
      const amount = Number(payment.total ?? 0)
      totals.total += amount
      totals.byMethod[payment.method] = (totals.byMethod[payment.method] ?? 0) + amount

      if (payment.method === 'CASH') totals.cash += amount
      else if (payment.method === 'CARD') totals.card += amount
      else if (payment.method === 'WALLET' || payment.method === 'ONLINE') totals.wallet += amount
      else totals.other += amount
    }

    return totals
  },

  async getRegisteredStaff({ locationId } = {}) {
    return db.all(
      `
      SELECT u.id, u.name, u.lastName, u.role, u.locationId
      FROM "user" u
      WHERE u.deletedAt IS NULL
        AND u.isActive = 1
        ${locationId ? 'AND (u.locationId IS NULL OR u.locationId = ?)' : ''}
      ORDER BY
        CASE u.role
          WHEN 'SUPER_ADMIN' THEN 1
          WHEN 'ADMIN' THEN 2
          WHEN 'MANAGER' THEN 3
          WHEN 'CASHIER' THEN 4
          WHEN 'WAITER' THEN 5
          WHEN 'CHEF' THEN 6
          WHEN 'KITCHEN_HELPER' THEN 7
          ELSE 8
        END,
        u.name ASC,
        u.lastName ASC
      `,
      locationId ? [locationId] : []
    )
  },

  async getOrdersForShift(shiftId) {
    if (!shiftId) return []

    const orders = await db.all(
      `
      SELECT
        o.id,
        o.status,
        o.subtotal,
        o.tax,
        o.discount,
        o.total,
        o.createdAt,
        o.updatedAt,
        o.paidAt,
        o.completedAt,
        o.canceledAt,
        o.cancelReason,
        o.canceledById,
        t.name AS tableName,
        u.name AS userName,
        u.lastName AS userLastName,
        COALESCE(SUM(op.amount), 0) AS paidAmount,
        GROUP_CONCAT(DISTINCT op.method) AS paymentMethods
      FROM "order" o
      LEFT JOIN restaurant_table t ON t.id = o.tableId
      LEFT JOIN "user" u ON u.id = o.userId
      LEFT JOIN order_payment op ON op.orderId = o.id AND op.deletedAt IS NULL
      WHERE o.shiftId = ?
        AND o.deletedAt IS NULL
      GROUP BY o.id
      ORDER BY COALESCE(o.paidAt, o.completedAt, o.updatedAt, o.createdAt) DESC
      `,
      [shiftId]
    )

    const orderIds = orders.map((order) => order.id)
    const [itemsByOrderId, auditByOrderId] = await Promise.all([
      this.getOrderItemsForOrders(orderIds),
      getOrderAuditLogsByOrderId(orderIds)
    ])

    return orders.map((order, index) => ({
      ...order,
      displayNumber: orders.length - index,
      total: Number(order.total ?? 0),
      paidAmount: Number(order.paidAmount ?? 0),
      paymentMethods: order.paymentMethods ? order.paymentMethods.split(',') : [],
      items: itemsByOrderId.get(order.id) ?? [],
      auditLogs: auditByOrderId.get(order.id) ?? []
    }))
  },

  async getOrderItemsForOrders(orderIds = []) {
    if (!orderIds.length) return new Map()

    const placeholders = orderIds.map(() => '?').join(',')
    const rows = await db.all(
      `
      SELECT
        oi.id,
        oi.orderId,
        oi.quantity,
        oi.unitPrice,
        oi.subtotal,
        oi.total,
        i.name AS itemName,
        iv.name AS variationName,
        GROUP_CONCAT(
          CASE
            WHEN m.name IS NULL THEN NULL
            WHEN oim.action = 'NORMAL' THEN m.name
            ELSE oim.action || ' ' || m.name
          END,
          ', '
        ) AS modifiers
      FROM order_item oi
      LEFT JOIN item i ON i.id = oi.itemId
      LEFT JOIN item_variation iv ON iv.id = oi.variationId
      LEFT JOIN order_item_modifier oim ON oim.orderItemId = oi.id AND oim.deletedAt IS NULL
      LEFT JOIN modifier m ON m.id = oim.modifierId
      WHERE oi.orderId IN (${placeholders})
        AND oi.deletedAt IS NULL
        AND oi.isActive = 1
      GROUP BY oi.id
      ORDER BY oi.createdAt ASC
      `,
      orderIds
    )

    return rows.reduce((map, row) => {
      const list = map.get(row.orderId) ?? []
      list.push({
        ...row,
        quantity: Number(row.quantity ?? 0),
        unitPrice: Number(row.unitPrice ?? 0),
        subtotal: Number(row.subtotal ?? 0),
        total: Number(row.total ?? 0),
        modifiers: row.modifiers || null
      })
      map.set(row.orderId, list)
      return map
    }, new Map())
  },

  async getSummary({ locationId }) {
    const location = locationId
      ? await db.get(`SELECT * FROM location WHERE id = ? AND deletedAt IS NULL LIMIT 1`, [
          locationId
        ])
      : null

    const activeShift = locationId ? await this.getActive({ locationId }) : null
    const openedBy = activeShift?.userId
      ? await db.get(
          `SELECT id, name, lastName, role FROM "user" WHERE id = ? AND deletedAt IS NULL LIMIT 1`,
          [activeShift.userId]
        )
      : null

    const totals = await this.getPaymentTotals(activeShift?.id)
    const staff = await this.getRegisteredStaff({ locationId })
    const orders = await this.getOrdersForShift(activeShift?.id)
    const expenses = this.getExpenses(activeShift?.id)

    return {
      location,
      activeShift,
      openedBy,
      totals,
      expenses,
      staff,
      orders
    }
  },

  // Cash taken from the drawer during a shift: { total, items }.
  getExpenses(shiftId) {
    return { total: shiftExpenses.total(shiftId), items: shiftExpenses.list(shiftId) }
  }
}
