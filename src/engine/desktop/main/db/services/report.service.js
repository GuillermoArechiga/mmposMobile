// COPY of mmPosApp/src/main/db/services/report.service.js (npm run engine). Do not edit here.
import { searchGlob } from '../../../shared/searchText.js'
import { db } from '../../../../platform/database.js'
import { getOrderAuditLogsByOrderId } from './orderAuditLogQuery.js'

const ORDER_DATE = 'COALESCE(o.paidAt, o.completedAt, o.updatedAt, o.createdAt)'
// A paid sale voided afterwards keeps its payments but is not a sale, as in the server's reports.
const PAID_ORDER = `o.status <> 'CANCELED' AND (
  o.status IN ('PAID', 'COMPLETED')
  OR EXISTS (
    SELECT 1
    FROM order_payment op_paid
    WHERE op_paid.orderId = o.id
      AND op_paid.deletedAt IS NULL
      AND COALESCE(op_paid.amount, 0) > 0
  )
)`
const PENDING_STATUSES = "'PENDING', 'IN_PROGRESS', 'SERVED', 'BILLING'"

// A sale only contributes to profit/margin when its cost is actually known
// and the item isn't variable-price (a typed-in-per-sale price has no
// meaningful fixed cost to compare it against). Sales that don't qualify
// still count toward revenue/quantity — they're just excluded from the
// cost/profit/margin figures instead of silently costing $0 (which used to
// read as a false 100% margin).
const COSTED_WITH_VARIATION =
  'COALESCE(oi.cost, iv.cost, i.cost) IS NOT NULL AND i.variablePrice = 0'
const COSTED_ITEM_ONLY = 'COALESCE(oi.cost, i.cost) IS NOT NULL AND i.variablePrice = 0'

// The order discount is stored on the order (total = items − discount); each
// line carries its share of it, in proportion to its amount.
const DISCOUNT_FACTOR =
  'COALESCE(CAST(o.total AS REAL) / NULLIF(CAST(o.total AS REAL) + COALESCE(o.discount, 0), 0), 0)'

// What the business really got for a sold line, for profit: its amount with
// paid extras (modifiers), minus its share of the order discount. Without the
// tax collected when the business deducts it; with it when the owner keeps it.
// Same rule as the backend report.
export const lineRevenueSql = (deductTax) =>
  `(oi.${deductTax ? 'subtotal' : 'total'} * ${DISCOUNT_FACTOR})`

// Business setting (synced): does profit leave out the tax collected? Default yes.
export function deductsTax() {
  const row = db.get(
    `SELECT deductTaxFromProfit FROM business WHERE deletedAt IS NULL ORDER BY updatedAt DESC LIMIT 1`
  )
  return row?.deductTaxFromProfit === undefined || row?.deductTaxFromProfit === null
    ? true
    : Boolean(row.deductTaxFromProfit)
}

const toNumber = (value) => Number(value ?? 0)

const normalizeLimit = (value, fallback = 12, max = 50) => {
  const parsed = Number(value)
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback
  return Math.min(Math.floor(parsed), max)
}

const startOfLocalDay = (date) => {
  const next = new Date(date)
  next.setHours(0, 0, 0, 0)
  return next
}

const addDays = (date, days) => {
  const next = new Date(date)
  next.setDate(next.getDate() + days)
  return next
}

const addMonths = (date, months) => {
  const next = new Date(date)
  next.setMonth(next.getMonth() + months)
  return next
}

const dateInputToLocalStart = (value, fallback) => {
  if (!value) return startOfLocalDay(fallback)

  const date = new Date(`${String(value).slice(0, 10)}T00:00:00`)
  if (Number.isNaN(date.getTime())) return startOfLocalDay(fallback)

  return date
}

const roundMoney = (value) => Math.round((toNumber(value) + Number.EPSILON) * 100) / 100

const localDateKey = (date) => {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate()
  ).padStart(2, '0')}`
}

const percentChange = (current, previous) => {
  const curr = toNumber(current)
  const prev = toNumber(previous)
  if (prev === 0) return curr === 0 ? 0 : 100
  return roundMoney(((curr - prev) / Math.abs(prev)) * 100)
}

const realOrderCondition = (alias = 'o') => `(
  COALESCE(${alias}.total, 0) > 0
  OR EXISTS (
    SELECT 1
    FROM order_item oi_real
    WHERE oi_real.orderId = ${alias}.id
      AND oi_real.deletedAt IS NULL
      AND oi_real.isActive = 1
  )
  OR EXISTS (
    SELECT 1
    FROM order_payment op_real
    WHERE op_real.orderId = ${alias}.id
      AND op_real.deletedAt IS NULL
  )
)`

export class ReportService {
  resolveRange(filters = {}) {
    const now = new Date()
    const today = startOfLocalDay(now)
    const preset = filters.preset || '30d'
    let start
    let end

    if (preset === 'today') {
      start = today
      end = addDays(today, 1)
    } else if (preset === 'yesterday') {
      start = addDays(today, -1)
      end = today
    } else if (preset === '7d') {
      start = addDays(today, -6)
      end = addDays(today, 1)
    } else if (preset === 'thisMonth') {
      start = new Date(today.getFullYear(), today.getMonth(), 1)
      end = addMonths(start, 1)
    } else if (preset === 'lastMonth') {
      end = new Date(today.getFullYear(), today.getMonth(), 1)
      start = addMonths(end, -1)
    } else if (preset === 'year') {
      start = new Date(today.getFullYear(), 0, 1)
      end = addDays(today, 1)
    } else if (preset === 'custom') {
      start = dateInputToLocalStart(filters.startDate, addDays(today, -29))
      end = addDays(dateInputToLocalStart(filters.endDate, today), 1)

      if (end <= start) {
        end = addDays(start, 1)
      }
    } else {
      start = addDays(today, -29)
      end = addDays(today, 1)
    }

    const diffDays = Math.max(1, Math.ceil((end - start) / 86400000))
    const requestedGroup = filters.groupBy || (diffDays > 92 ? 'month' : 'day')
    // A single day of data is too little to show as a day-by-day trend — group
    // by hour instead so today/yesterday reveal the time-of-day pattern.
    const groupBy =
      preset === 'today' || preset === 'yesterday'
        ? 'hour'
        : requestedGroup === 'month' || diffDays > 120
          ? 'month'
          : 'day'

    return {
      preset,
      groupBy,
      start,
      end,
      startDate: start.toISOString(),
      endDate: end.toISOString(),
      diffDays
    }
  }

  orderWhere({ range, locationId, salesOnly = false }) {
    const clauses = [
      'o.deletedAt IS NULL',
      realOrderCondition('o'),
      `datetime(${ORDER_DATE}) >= datetime(?)`,
      `datetime(${ORDER_DATE}) < datetime(?)`
    ]
    const params = [range.startDate, range.endDate]

    if (locationId) {
      clauses.push('o.locationId = ?')
      params.push(locationId)
    }

    if (salesOnly) {
      clauses.push(PAID_ORDER)
    }

    return {
      sql: clauses.join('\n        AND '),
      params
    }
  }

  previousRange(range) {
    const start = new Date(range.start)
    const end = new Date(range.end)
    const durationMs = end.getTime() - start.getTime()
    const previousEnd = new Date(start)
    const previousStart = new Date(start.getTime() - durationMs)

    return {
      ...range,
      start: previousStart,
      end: previousEnd,
      startDate: previousStart.toISOString(),
      endDate: previousEnd.toISOString()
    }
  }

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
  }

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
  }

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
  }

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
  }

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

  // Top sellers ranked by quantity — one row per sold item (if it has no
  // variations) or per sold variation (if it does), never a parent rollup.
  // Reuses the same flattened shape as the Products list: without this, an
  // item with several variations would lump all of them under one parent
  // name and hide which specific variation is actually the best seller.
  async getTopSelling(range, locationId, limit) {
    const where = this.orderWhere({ range, locationId, salesOnly: true })
    const unionSql = this._productsUnionSql(where)
    // The WHERE clause appears once per UNION branch, so its params must too.
    const whereParamsX2 = [...where.params, ...where.params]

    const rows = await db.all(
      `SELECT * FROM (${unionSql}) ORDER BY quantity DESC, netSales DESC LIMIT ?`,
      [...whereParamsX2, limit]
    )

    return rows.map((row) => {
      const itemRevenue = roundMoney(row.itemRevenue)
      const totalCost = roundMoney(row.totalCost)
      const grossProfit = roundMoney(itemRevenue - totalCost)
      return {
        itemId: row.itemId,
        variationId: row.variationId,
        name: row.name ?? 'Unknown item',
        categoryName: row.categoryName ?? 'Uncategorized',
        quantity: toNumber(row.quantity),
        netSales: roundMoney(row.netSales),
        averagePrice: roundMoney(row.averagePrice),
        itemRevenue,
        totalCost,
        grossProfit,
        marginPct: itemRevenue > 0 ? roundMoney((grossProfit / itemRevenue) * 100) : 0,
        hasCost: toNumber(row.costedUnits) > 0
      }
    })
  }

  // One row per sold unit: a line sold without a variation rolls up under its
  // item, a line sold through a variation under that variation. Grouping by what
  // was actually sold (not by whether the item has variation rows today) keeps
  // every past sale visible after a product is switched between SINGLE and
  // VARIATION — the old "has variations" test silently dropped a switched
  // item's earlier sales from this report. Expressed
  // as a single UNION so ORDER BY/LIMIT/OFFSET paginate the combined,
  // correctly-sorted result directly in SQL instead of over-fetching.
  _productsUnionSql(where, deductTax = deductsTax()) {
    const revenue = lineRevenueSql(deductTax)
    return `
      SELECT
        i.id AS itemId, NULL AS variationId, i.name AS name, c.name AS categoryName,
        COALESCE(SUM(oi.quantity), 0) AS quantity,
        COALESCE(SUM(oi.total), 0) AS netSales,
        COALESCE(SUM(${revenue}) / NULLIF(SUM(oi.quantity), 0), 0) AS averagePrice,
        COALESCE(SUM(CASE WHEN ${COSTED_ITEM_ONLY} THEN ${revenue} ELSE 0 END), 0) AS itemRevenue,
        COALESCE(SUM(CASE WHEN ${COSTED_ITEM_ONLY} THEN COALESCE(oi.cost, i.cost) * oi.quantity ELSE 0 END), 0) AS totalCost,
        COALESCE(SUM(CASE WHEN ${COSTED_ITEM_ONLY} THEN oi.quantity ELSE 0 END), 0) AS costedUnits
      FROM order_item oi
      INNER JOIN "order" o ON o.id = oi.orderId
      LEFT JOIN item i ON i.id = oi.itemId
      LEFT JOIN category c ON c.id = i.categoryId
      WHERE oi.deletedAt IS NULL
        AND oi.isActive = 1
        AND oi.variationId IS NULL
        AND ${where.sql}
      GROUP BY i.id, i.name, c.name

      UNION ALL

      SELECT
        i.id AS itemId, iv.id AS variationId, i.name || ' · ' || iv.name AS name, c.name AS categoryName,
        COALESCE(SUM(oi.quantity), 0) AS quantity,
        COALESCE(SUM(oi.total), 0) AS netSales,
        COALESCE(SUM(${revenue}) / NULLIF(SUM(oi.quantity), 0), 0) AS averagePrice,
        COALESCE(SUM(CASE WHEN ${COSTED_WITH_VARIATION} THEN ${revenue} ELSE 0 END), 0) AS itemRevenue,
        COALESCE(SUM(CASE WHEN ${COSTED_WITH_VARIATION} THEN COALESCE(oi.cost, iv.cost, i.cost) * oi.quantity ELSE 0 END), 0) AS totalCost,
        COALESCE(SUM(CASE WHEN ${COSTED_WITH_VARIATION} THEN oi.quantity ELSE 0 END), 0) AS costedUnits
      FROM order_item oi
      INNER JOIN "order" o ON o.id = oi.orderId
      INNER JOIN item_variation iv ON iv.id = oi.variationId
      LEFT JOIN item i ON i.id = oi.itemId
      LEFT JOIN category c ON c.id = i.categoryId
      WHERE oi.deletedAt IS NULL
        AND oi.isActive = 1
        AND oi.variationId IS NOT NULL
        AND ${where.sql}
      GROUP BY i.id, iv.id, iv.name, c.name
    `
  }

  // Paginated Products list — kept separate from getSummary() so paging
  // through the full catalog doesn't re-run the other KPI/trend queries on
  // every page click (same reasoning as getOrders()).
  async getProducts(filters = {}) {
    const range = this.resolveRange(filters)
    const locationId = filters.locationId || null
    const pageSize = normalizeLimit(filters.pageSize, 50, 200)
    const page = Math.max(1, Math.floor(Number(filters.page)) || 1)

    const where = this.orderWhere({ range, locationId, salesOnly: true })
    const unionSql = this._productsUnionSql(where)
    // The WHERE clause appears once per UNION branch, so its params must too.
    const whereParamsX2 = [...where.params, ...where.params]

    // Optional text filter (the Products list's search bar): matches the product
    // — or "product · variation" — name and its category. What the user
    // types is matched literally, without accents or capitals.
    const term = String(filters.search ?? '')
      .trim()
      .slice(0, 100)
    const searchSql = term ? `WHERE (p.name GLOB ? OR p.categoryName GLOB ?)` : ''
    const pattern = searchGlob(term)
    const searchParams = term ? [pattern, pattern] : []

    const countRow = await db.get(`SELECT COUNT(*) AS total FROM (${unionSql}) p ${searchSql}`, [
      ...whereParamsX2,
      ...searchParams
    ])
    const total = Number(countRow?.total ?? 0)
    const totalPages = Math.max(1, Math.ceil(total / pageSize))
    const safePage = Math.min(page, totalPages)
    const offset = (safePage - 1) * pageSize

    const rows = await db.all(
      `SELECT * FROM (${unionSql}) p ${searchSql} ORDER BY quantity DESC, netSales DESC LIMIT ? OFFSET ?`,
      [...whereParamsX2, ...searchParams, pageSize, offset]
    )

    const items = rows.map((row) => {
      const itemRevenue = roundMoney(row.itemRevenue)
      const totalCost = roundMoney(row.totalCost)
      const grossProfit = roundMoney(itemRevenue - totalCost)
      return {
        itemId: row.itemId,
        variationId: row.variationId,
        name: row.name ?? 'Unknown item',
        categoryName: row.categoryName ?? 'Uncategorized',
        quantity: toNumber(row.quantity),
        netSales: roundMoney(row.netSales),
        averagePrice: roundMoney(row.averagePrice),
        itemRevenue,
        totalCost,
        grossProfit,
        marginPct: itemRevenue > 0 ? roundMoney((grossProfit / itemRevenue) * 100) : 0,
        hasCost: toNumber(row.costedUnits) > 0
      }
    })

    return { items, total, page: safePage, pageSize, totalPages }
  }

  async getCategorySales(range, locationId) {
    const where = this.orderWhere({ range, locationId, salesOnly: true })
    const rows = await db.all(
      `
      SELECT
        COALESCE(c.id, 'uncategorized') AS id,
        COALESCE(c.name, 'Uncategorized') AS name,
        COUNT(DISTINCT o.id) AS orderCount,
        COALESCE(SUM(oi.quantity), 0) AS quantity,
        COALESCE(SUM(oi.total), 0) AS netSales
      FROM order_item oi
      INNER JOIN "order" o ON o.id = oi.orderId
      LEFT JOIN item i ON i.id = oi.itemId
      LEFT JOIN category c ON c.id = i.categoryId
      WHERE oi.deletedAt IS NULL
        AND oi.isActive = 1
        AND ${where.sql}
      GROUP BY COALESCE(c.id, 'uncategorized'), COALESCE(c.name, 'Uncategorized')
      ORDER BY netSales DESC
      `,
      where.params
    )

    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      orderCount: toNumber(row.orderCount),
      quantity: toNumber(row.quantity),
      netSales: roundMoney(row.netSales)
    }))
  }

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
  }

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
  }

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
  }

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
  }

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
  }

  async getInventorySummary(range, locationId) {
    const locationClause = locationId ? 'AND ii.locationId = ?' : ''
    const params = locationId ? [locationId] : []

    const stats = await db.get(
      `
      SELECT
        COUNT(*) AS trackedItems,
        COALESCE(SUM(ii.quantity), 0) AS stockUnits,
        SUM(CASE WHEN ii.minStock IS NOT NULL AND ii.quantity <= ii.minStock THEN 1 ELSE 0 END) AS lowStockCount,
        COALESCE(SUM(ii.quantity * COALESCE(ii.avgCost, ii.lastCost, iv.cost, i.cost, 0)), 0) AS inventoryValue
      FROM inventory_item ii
      INNER JOIN item i ON i.id = ii.itemId
      LEFT JOIN item_variation iv ON iv.id = ii.variationId
      WHERE ii.deletedAt IS NULL
        AND i.deletedAt IS NULL
        AND i.trackInventory = 1
        -- Excludes stock rows that contradict the item's inventoryMode — such a
        -- row is unreachable by every sale, so counting it double-counts the
        -- item in units and valuation. See InventoryService#_assertVariationMatchesMode.
        AND (
          CASE WHEN i.inventoryMode = 'VARIATION'
               THEN ii.variationId IS NOT NULL
               ELSE ii.variationId IS NULL
          END
        )
        ${locationClause}
      `,
      params
    )

    const lowStock = await db.all(
      `
      SELECT
        ii.id,
        i.name,
        l.name AS locationName,
        ii.quantity,
        ii.minStock,
        ii.maxStock
      FROM inventory_item ii
      INNER JOIN item i ON i.id = ii.itemId
      LEFT JOIN location l ON l.id = ii.locationId
      WHERE ii.deletedAt IS NULL
        AND i.deletedAt IS NULL
        AND i.trackInventory = 1
        AND ii.minStock IS NOT NULL
        AND ii.quantity <= ii.minStock
        -- See the matching comment on getInventorySummary's stats query.
        AND (
          CASE WHEN i.inventoryMode = 'VARIATION'
               THEN ii.variationId IS NOT NULL
               ELSE ii.variationId IS NULL
          END
        )
        ${locationClause}
      ORDER BY (ii.quantity - ii.minStock) ASC, i.name ASC
      `,
      params
    )

    // Reorder priority + dead stock share one query: both need each tracked
    // item's current stock alongside how much of it actually sold during the
    // report range, so "urgent" (sells fast, running low) and "stuck"
    // (sitting with zero sales) can be told apart from the same numbers.
    const where = this.orderWhere({ range, locationId, salesOnly: true })
    const movementRows = await db.all(
      `
      WITH sales AS (
        SELECT oi.itemId, oi.variationId, COALESCE(SUM(oi.quantity), 0) AS soldQty
        FROM order_item oi
        INNER JOIN "order" o ON o.id = oi.orderId
        WHERE oi.deletedAt IS NULL
          AND oi.isActive = 1
          AND ${where.sql}
        GROUP BY oi.itemId, oi.variationId
      )
      SELECT
        ii.id,
        i.name || CASE WHEN iv.name IS NOT NULL THEN ' · ' || iv.name ELSE '' END AS name,
        l.name AS locationName,
        ii.quantity,
        COALESCE(ii.avgCost, ii.lastCost, iv.cost, i.cost, 0) AS unitCost,
        COALESCE(s.soldQty, 0) AS soldQty
      FROM inventory_item ii
      INNER JOIN item i ON i.id = ii.itemId
      LEFT JOIN item_variation iv ON iv.id = ii.variationId
      LEFT JOIN location l ON l.id = ii.locationId
      LEFT JOIN sales s
        ON s.itemId = ii.itemId
        AND (s.variationId = ii.variationId OR (s.variationId IS NULL AND ii.variationId IS NULL))
      WHERE ii.deletedAt IS NULL
        AND i.deletedAt IS NULL
        AND i.trackInventory = 1
        -- Excludes stock rows that contradict the item's inventoryMode — such a
        -- row is unreachable by every sale, so counting it double-counts the
        -- item in units and valuation. See InventoryService#_assertVariationMatchesMode.
        AND (
          CASE WHEN i.inventoryMode = 'VARIATION'
               THEN ii.variationId IS NOT NULL
               ELSE ii.variationId IS NULL
          END
        )
        ${locationClause}
      `,
      [...where.params, ...params]
    )

    const withMetrics = movementRows.map((row) => {
      const quantity = toNumber(row.quantity)
      const unitCost = roundMoney(row.unitCost)
      const soldQty = toNumber(row.soldQty)
      const velocityPerDay = soldQty / range.diffDays
      return {
        id: row.id,
        name: row.name,
        locationName: row.locationName ?? '-',
        quantity,
        value: roundMoney(quantity * unitCost),
        soldQty,
        velocityPerDay,
        daysRemaining: velocityPerDay > 0 ? quantity / velocityPerDay : null
      }
    })

    // A single stray sale over a long range (e.g. 1 unit/year) produces a
    // technically-correct but useless "12,768 days remaining" — cap to a
    // 90-day horizon so this only surfaces stock that's actually worth
    // paying attention to soon.
    const reorderPriority = withMetrics
      .filter((row) => row.soldQty > 0 && row.daysRemaining !== null && row.daysRemaining <= 90)
      .sort((a, b) => a.daysRemaining - b.daysRemaining)
      .map((row) => ({ ...row, daysRemaining: roundMoney(row.daysRemaining) }))

    const deadStock = withMetrics
      .filter((row) => row.quantity > 0 && row.soldQty === 0)
      // Rank by tied-up capital first, falling back to raw quantity so items
      // with no recorded cost don't all collapse to an unordered tie at $0.
      .sort((a, b) => b.value - a.value || b.quantity - a.quantity)

    return {
      trackedItems: toNumber(stats?.trackedItems),
      stockUnits: toNumber(stats?.stockUnits),
      lowStockCount: toNumber(stats?.lowStockCount),
      inventoryValue: roundMoney(stats?.inventoryValue),
      lowStock: lowStock.map((row) => ({
        id: row.id,
        name: row.name,
        locationName: row.locationName ?? '-',
        quantity: toNumber(row.quantity),
        minStock: toNumber(row.minStock),
        maxStock: row.maxStock == null ? null : toNumber(row.maxStock)
      })),
      reorderPriority,
      deadStock
    }
  }

  async getCatalogSummary() {
    const row = await db.get(
      `
      SELECT
        (SELECT COUNT(*) FROM item WHERE deletedAt IS NULL AND isActive = 1) AS activeItems,
        (SELECT COUNT(*) FROM category WHERE deletedAt IS NULL AND isActive = 1) AS activeCategories,
        (SELECT COUNT(*) FROM "user" WHERE deletedAt IS NULL AND isActive = 1) AS activeUsers,
        (SELECT COUNT(*) FROM location WHERE deletedAt IS NULL AND isActive = 1) AS activeLocations
      `
    )

    return {
      activeItems: toNumber(row?.activeItems),
      activeCategories: toNumber(row?.activeCategories),
      activeUsers: toNumber(row?.activeUsers),
      activeLocations: toNumber(row?.activeLocations)
    }
  }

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
  }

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
  }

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
    const total = Number(countRow?.total ?? 0)
    const totalPages = Math.max(1, Math.ceil(total / pageSize))
    const safePage = Math.min(page, totalPages)
    const offset = (safePage - 1) * pageSize

    const items = await this.getRecentOrders(range, locationId, pageSize, offset)

    return { items, total, page: safePage, pageSize, totalPages }
  }

  async getSummary(filters = {}) {
    const range = this.resolveRange(filters)
    const locationId = filters.locationId || null
    const limit = normalizeLimit(filters.limit)
    const previousRange = this.previousRange(range)

    const [
      totals,
      previousTotals,
      profit,
      previousProfit,
      paymentMethods,
      salesTrend,
      topItems,
      categorySales,
      orderStatuses,
      hourlySales,
      staffSales,
      tableSales,
      locationSales,
      inventory,
      catalog,
      cancellations,
      drawerExpenses,
      previousDrawerExpenses
    ] = await Promise.all([
      this.getSalesTotals(range, locationId),
      this.getSalesTotals(previousRange, locationId),
      this.getProfitTotals(range, locationId),
      this.getProfitTotals(previousRange, locationId),
      this.getPaymentMethods(range, locationId),
      this.getSalesTrend(range, locationId),
      this.getTopSelling(range, locationId, limit),
      this.getCategorySales(range, locationId),
      this.getOrderStatuses(range, locationId),
      this.getHourlySales(range, locationId),
      this.getStaffSales(range, locationId),
      this.getTableSales(range, locationId),
      this.getLocationSales(range, locationId),
      this.getInventorySummary(range, locationId),
      this.getCatalogSummary(),
      this.getCancellations(range, locationId),
      this.getDrawerExpenses(range, locationId),
      this.getDrawerExpenses(previousRange, locationId, 1)
    ])

    // The cash spent from the drawer in the same period, as information. It is
    // not subtracted (products bought with it are already costed in gross
    // profit), so netProfit equals grossProfit.
    const withExpenses = (p, d) => ({
      ...p,
      drawerExpenses: d.total,
      drawerExpenseCount: d.count,
      netProfit: p.grossProfit
    })
    const profitNet = withExpenses(profit, drawerExpenses)
    const previousProfitNet = withExpenses(previousProfit, previousDrawerExpenses)

    return {
      range: {
        preset: range.preset,
        groupBy: range.groupBy,
        startDate: range.startDate,
        endDate: range.endDate
      },
      filters: {
        locationId,
        limit
      },
      totals,
      profit: profitNet,
      drawerExpenses,
      comparison: {
        previous: previousTotals,
        netSalesChange: percentChange(totals.netSales, previousTotals.netSales),
        orderCountChange: percentChange(totals.paidOrders, previousTotals.paidOrders),
        averageTicketChange: percentChange(totals.averageTicket, previousTotals.averageTicket),
        grossProfitChange: percentChange(profit.grossProfit, previousProfit.grossProfit),
        netProfitChange: percentChange(profitNet.netProfit, previousProfitNet.netProfit)
      },
      paymentMethods,
      salesTrend,
      topItems,
      categorySales,
      orderStatuses,
      hourlySales,
      staffSales,
      tableSales,
      locationSales,
      inventory,
      catalog,
      cancellations
    }
  }
}
