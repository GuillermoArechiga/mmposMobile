// COPY of mmPosApp/src/main/db/services/report/products.js (npm run engine). Do not edit here.
import { searchGlob } from '../../../../shared/searchText.js'
import { db } from '../../../../../platform/database.js'
import {
  COSTED_WITH_VARIATION,
  COSTED_ITEM_ONLY,
  lineRevenueSql,
  deductsTax,
  soldProduct
} from './sql.js'
import { toNumber, normalizeLimit, roundMoney, pageOf } from './values.js'

/** What sold. */
export const reportProducts = {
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

    return rows.map(soldProduct)
  },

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
  },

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
    const { total, totalPages, safePage, offset } = pageOf(countRow, page, pageSize)

    const rows = await db.all(
      `SELECT * FROM (${unionSql}) p ${searchSql} ORDER BY quantity DESC, netSales DESC LIMIT ? OFFSET ?`,
      [...whereParamsX2, ...searchParams, pageSize, offset]
    )

    const items = rows.map(soldProduct)

    return { items, total, page: safePage, pageSize, totalPages }
  },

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
}
