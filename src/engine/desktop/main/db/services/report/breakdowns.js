// COPY of mmPosApp/src/main/db/services/report/breakdowns.js (npm run engine). Do not edit here.
import { db } from '../../../../../platform/database.js'
import { ORDER_DATE } from './sql.js'
import { toNumber, roundMoney } from './values.js'

/** Sales split by something: hour, person, table, location, payment. */
export const reportBreakdowns = {
  async getPaymentMethods(range, locationId) {
    const where = this.orderWhere({ range, locationId, salesOnly: true })
    const rows = await db.all(
      `
      SELECT
        op.method,
        COUNT(DISTINCT op.orderId) AS orderCount,
        COALESCE(SUM(op.amount), 0) AS total
      FROM order_payment op
      INNER JOIN "order" o ON o.id = op.orderId
      WHERE op.deletedAt IS NULL
        AND ${where.sql}
      GROUP BY op.method
      ORDER BY total DESC
      `,
      where.params
    )

    return rows.map((row) => ({
      method: row.method ?? 'OTHER',
      orderCount: toNumber(row.orderCount),
      total: roundMoney(row.total)
    }))
  },

  async getOrderStatuses(range, locationId) {
    const where = this.orderWhere({ range, locationId })
    const rows = await db.all(
      `
      SELECT status, COUNT(*) AS count, COALESCE(SUM(total), 0) AS total
      FROM "order" o
      WHERE ${where.sql}
      GROUP BY status
      ORDER BY count DESC
      `,
      where.params
    )

    return rows.map((row) => ({
      status: row.status,
      count: toNumber(row.count),
      total: roundMoney(row.total)
    }))
  },

  async getHourlySales(range, locationId) {
    const where = this.orderWhere({ range, locationId, salesOnly: true })
    const rows = await db.all(
      `
      SELECT
        strftime('%H', datetime(${ORDER_DATE}, 'localtime')) AS hour,
        COUNT(*) AS orderCount,
        COALESCE(SUM(total), 0) AS netSales
      FROM "order" o
      WHERE ${where.sql}
      GROUP BY hour
      ORDER BY hour ASC
      `,
      where.params
    )

    const byHour = new Map(rows.map((row) => [Number(row.hour), row]))

    return Array.from({ length: 24 }, (_, hour) => {
      const row = byHour.get(hour)
      return {
        hour,
        label: `${String(hour).padStart(2, '0')}:00`,
        orderCount: toNumber(row?.orderCount),
        netSales: roundMoney(row?.netSales)
      }
    })
  },

  async getStaffSales(range, locationId) {
    const where = this.orderWhere({ range, locationId, salesOnly: true })
    const rows = await db.all(
      `
      SELECT
        u.id,
        u.name,
        u.lastName,
        u.role,
        COUNT(*) AS orderCount,
        COALESCE(SUM(o.total), 0) AS netSales,
        COALESCE(AVG(o.total), 0) AS averageTicket
      FROM "order" o
      LEFT JOIN "user" u ON u.id = o.userId
      WHERE ${where.sql}
      GROUP BY u.id, u.name, u.lastName, u.role
      ORDER BY netSales DESC
      `,
      where.params
    )

    return rows.map((row) => ({
      id: row.id,
      name: `${row.name ?? ''} ${row.lastName ?? ''}`.trim() || 'Unknown user',
      role: row.role ?? '-',
      orderCount: toNumber(row.orderCount),
      netSales: roundMoney(row.netSales),
      averageTicket: roundMoney(row.averageTicket)
    }))
  },

  async getTableSales(range, locationId) {
    const where = this.orderWhere({ range, locationId, salesOnly: true })
    const rows = await db.all(
      `
      SELECT
        t.id,
        t.name,
        t.area,
        COUNT(*) AS orderCount,
        COALESCE(SUM(o.total), 0) AS netSales,
        COALESCE(AVG(o.total), 0) AS averageTicket
      FROM "order" o
      LEFT JOIN restaurant_table t ON t.id = o.tableId
      WHERE o.tableId IS NOT NULL
        AND ${where.sql}
      GROUP BY t.id, t.name, t.area
      ORDER BY netSales DESC
      `,
      where.params
    )

    return rows.map((row) => ({
      id: row.id,
      name: row.name ?? 'Unknown table',
      area: row.area ?? '-',
      orderCount: toNumber(row.orderCount),
      netSales: roundMoney(row.netSales),
      averageTicket: roundMoney(row.averageTicket)
    }))
  },

  async getLocationSales(range, locationId) {
    const where = this.orderWhere({ range, locationId, salesOnly: true })
    const rows = await db.all(
      `
      SELECT
        l.id,
        COALESCE(l.name, 'No location') AS name,
        COUNT(*) AS orderCount,
        COALESCE(SUM(o.total), 0) AS netSales,
        COALESCE(AVG(o.total), 0) AS averageTicket
      FROM "order" o
      LEFT JOIN location l ON l.id = o.locationId
      WHERE ${where.sql}
      GROUP BY l.id, COALESCE(l.name, 'No location')
      ORDER BY netSales DESC
      `,
      where.params
    )

    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      orderCount: toNumber(row.orderCount),
      netSales: roundMoney(row.netSales),
      averageTicket: roundMoney(row.averageTicket)
    }))
  }
}
