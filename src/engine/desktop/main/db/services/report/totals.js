// COPY of mmPosApp/src/main/db/services/report/totals.js (npm run engine). Do not edit here.
import { db } from '../../../../../platform/database.js'
import {
  ORDER_DATE,
  PAID_ORDER,
  PENDING_STATUSES,
  COSTED_WITH_VARIATION,
  lineRevenueSql,
  deductsTax
} from './sql.js'
import {
  toNumber,
  startOfLocalDay,
  addDays,
  addMonths,
  roundMoney,
  localDateKey
} from './values.js'

/** The totals of a period. */
export const reportTotals = {
  async getSalesTotals(range, locationId) {
    const where = this.orderWhere({ range, locationId })

    const row = await db.get(
      `
      SELECT
        COUNT(*) AS totalOrders,
        SUM(CASE WHEN ${PAID_ORDER} THEN 1 ELSE 0 END) AS paidOrders,
        SUM(CASE WHEN o.status IN (${PENDING_STATUSES}) THEN 1 ELSE 0 END) AS pendingOrders,
        SUM(CASE WHEN o.status = 'CANCELED' THEN 1 ELSE 0 END) AS canceledOrders,
        COALESCE(SUM(CASE WHEN ${PAID_ORDER} THEN o.subtotal ELSE 0 END), 0) AS grossSales,
        COALESCE(SUM(CASE WHEN ${PAID_ORDER} THEN COALESCE(o.discount, 0) ELSE 0 END), 0) AS discounts,
        COALESCE(SUM(CASE WHEN ${PAID_ORDER} THEN COALESCE(o.tax, 0) ELSE 0 END), 0) AS tax,
        COALESCE(SUM(CASE WHEN ${PAID_ORDER} THEN o.total ELSE 0 END), 0) AS netSales,
        COALESCE(AVG(CASE WHEN ${PAID_ORDER} THEN o.total END), 0) AS averageTicket,
        COALESCE(MAX(CASE WHEN ${PAID_ORDER} THEN o.total ELSE 0 END), 0) AS largestTicket
      FROM "order" o
      WHERE ${where.sql}
      `,
      where.params
    )

    return {
      totalOrders: toNumber(row?.totalOrders),
      paidOrders: toNumber(row?.paidOrders),
      pendingOrders: toNumber(row?.pendingOrders),
      canceledOrders: toNumber(row?.canceledOrders),
      grossSales: roundMoney(row?.grossSales),
      discounts: roundMoney(row?.discounts),
      tax: roundMoney(row?.tax),
      netSales: roundMoney(row?.netSales),
      averageTicket: roundMoney(row?.averageTicket),
      largestTicket: roundMoney(row?.largestTicket)
    }
  },

  // Gross profit over sold items: what each line really brought in (see
  // lineRevenueSql) minus its cost. Uses the per-sale cost snapshot (oi.cost);
  // order items created before the snapshot fall back to the sold variation's
  // cost, then the item's current cost.
  async getProfitTotals(range, locationId) {
    const revenue = lineRevenueSql(deductsTax())
    const where = this.orderWhere({ range, locationId, salesOnly: true })
    const row = await db.get(
      `
      SELECT
        COALESCE(SUM(${revenue}), 0) AS itemRevenue,
        COALESCE(SUM(CASE WHEN ${COSTED_WITH_VARIATION} THEN ${revenue} ELSE 0 END), 0) AS costedRevenue,
        COALESCE(SUM(CASE WHEN ${COSTED_WITH_VARIATION} THEN COALESCE(oi.cost, iv.cost, i.cost) * oi.quantity ELSE 0 END), 0) AS totalCost,
        COALESCE(SUM(CASE WHEN ${COSTED_WITH_VARIATION} THEN oi.quantity ELSE 0 END), 0) AS costedUnits,
        COALESCE(SUM(CASE WHEN NOT (${COSTED_WITH_VARIATION}) THEN oi.quantity ELSE 0 END), 0) AS unitsWithoutCost
      FROM order_item oi
      INNER JOIN "order" o ON o.id = oi.orderId
      LEFT JOIN item i ON i.id = oi.itemId
      LEFT JOIN item_variation iv ON iv.id = oi.variationId
      WHERE oi.deletedAt IS NULL
        AND oi.isActive = 1
        AND ${where.sql}
      `,
      where.params
    )

    const itemRevenue = roundMoney(row?.itemRevenue)
    const costedRevenue = roundMoney(row?.costedRevenue)
    const totalCost = roundMoney(row?.totalCost)
    const grossProfit = roundMoney(costedRevenue - totalCost)
    const marginPct = costedRevenue > 0 ? roundMoney((grossProfit / costedRevenue) * 100) : 0

    return {
      itemRevenue,
      totalCost,
      grossProfit,
      marginPct,
      hasCost: toNumber(row?.costedUnits) > 0,
      unitsWithoutCost: toNumber(row?.unitsWithoutCost),
      // Share of the sales whose cost is known: the profit only covers those.
      costedSalesPct:
        itemRevenue > 0 ? roundMoney(Math.min(100, (costedRevenue / itemRevenue) * 100)) : 100
    }
  },

  // Cash a cashier took out of the drawer (supplier, ice...) in the range,
  // dated by when it was spent; the location is its shift's. Same rules as the
  // backend report: information only, never subtracted from gross profit (that
  // cash mostly pays for products whose cost is already in it).
  async getDrawerExpenses(range, locationId, limit = 200) {
    const clauses = [
      'e.deletedAt IS NULL',
      'datetime(e.createdAt) >= datetime(?)',
      'datetime(e.createdAt) < datetime(?)'
    ]
    const params = [range.startDate, range.endDate]
    if (locationId) {
      clauses.push('s.locationId = ?')
      params.push(locationId)
    }
    const from = `FROM shift_expense e JOIN shift s ON s.id = e.shiftId WHERE ${clauses.join(' AND ')}`

    const agg = await db.get(
      `SELECT COALESCE(SUM(e.amount), 0) AS total, COUNT(*) AS count ${from}`,
      params
    )
    const rows = await db.all(
      `SELECT e.id, e.amount, e.note, e.createdAt, e.shiftId,
              TRIM(COALESCE(u.name, '') || ' ' || COALESCE(u.lastName, '')) AS userName,
              l.name AS locationName
       FROM shift_expense e
       JOIN shift s ON s.id = e.shiftId
       LEFT JOIN "user" u ON u.id = e.userId
       LEFT JOIN location l ON l.id = s.locationId
       WHERE ${clauses.join(' AND ')}
       ORDER BY e.createdAt DESC
       LIMIT ?`,
      [...params, limit]
    )

    return {
      total: roundMoney(agg?.total),
      count: toNumber(agg?.count),
      items: rows.map((r) => ({
        id: r.id,
        amount: roundMoney(r.amount),
        note: r.note ?? null,
        createdAt: r.createdAt,
        shiftId: r.shiftId,
        userName: r.userName || null,
        locationName: r.locationName ?? null
      }))
    }
  },

  async getSalesTrend(range, locationId) {
    const where = this.orderWhere({ range, locationId, salesOnly: true })
    const bucketFormat =
      range.groupBy === 'hour' ? '%H' : range.groupBy === 'month' ? '%Y-%m' : '%Y-%m-%d'
    const rows = await db.all(
      `
      SELECT
        strftime('${bucketFormat}', datetime(${ORDER_DATE}, 'localtime')) AS bucket,
        COUNT(*) AS orderCount,
        COALESCE(SUM(o.total), 0) AS netSales,
        COALESCE(AVG(o.total), 0) AS averageTicket
      FROM "order" o
      WHERE ${where.sql}
      GROUP BY bucket
      ORDER BY bucket ASC
      `,
      where.params
    )

    const byBucket = new Map(rows.map((row) => [row.bucket, row]))
    const buckets = []

    if (range.groupBy === 'hour') {
      for (let hour = 0; hour < 24; hour++) {
        buckets.push(String(hour).padStart(2, '0'))
      }
    } else if (range.groupBy === 'month') {
      let cursor = new Date(range.start.getFullYear(), range.start.getMonth(), 1)
      while (cursor < range.end) {
        const bucket = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}`
        buckets.push(bucket)
        cursor = addMonths(cursor, 1)
      }
    } else {
      let cursor = startOfLocalDay(range.start)
      while (cursor < range.end) {
        buckets.push(localDateKey(cursor))
        cursor = addDays(cursor, 1)
      }
    }

    return buckets.map((bucket) => {
      const row = byBucket.get(bucket)
      return {
        bucket,
        orderCount: toNumber(row?.orderCount),
        netSales: roundMoney(row?.netSales),
        averageTicket: roundMoney(row?.averageTicket)
      }
    })
  }
}
