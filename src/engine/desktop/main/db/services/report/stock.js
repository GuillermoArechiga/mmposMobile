// COPY of mmPosApp/src/main/db/services/report/stock.js (npm run engine). Do not edit here.
import { db } from '../../../../../platform/database.js'
import { ROW_MATCHES_MODE } from '../stockRows.js'
import { toNumber, roundMoney } from './values.js'

/** Stock and catalogue figures. */
export const reportStock = {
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
        AND ${ROW_MATCHES_MODE}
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
        AND ${ROW_MATCHES_MODE}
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
        AND ${ROW_MATCHES_MODE}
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
  },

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
}
