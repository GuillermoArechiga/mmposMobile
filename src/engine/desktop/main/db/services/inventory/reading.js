// COPY of mmPosApp/src/main/db/services/inventory/reading.js (npm run engine). Do not edit here.
import { db } from '../../../../../platform/database.js'
import { ROW_MATCHES_MODE } from '../stockRows.js'

/** What is in stock, and how it moved. */
export const stockReading = {
  getStock({ locationId } = {}) {
    if (!locationId) return []
    return db.all(
      `SELECT
         ii.id, ii.locationId, ii.itemId, ii.variationId,
         ii.quantity, ii.minStock, ii.maxStock,
         ii.avgCost, ii.lastCost,
         ii.version, ii.updatedAt, ii.createdAt,
         i.name AS itemName, i.cost AS itemCost, i.price AS itemPrice,
         i.isActive AS itemActive, i.soldByWeight,
         -- A VARIATION-mode row's meaningful code lives on the variation
         -- (an item-level barcode/sku goes unused once it has variations),
         -- so prefer the variation's when this row has one.
         COALESCE(iv.sku, i.sku) AS sku,
         COALESCE(iv.barcode, i.barcode) AS barcode,
         c.name AS categoryName,
         iv.name AS variationName, iv.cost AS variationCost, iv.price AS variationPrice
       FROM inventory_item ii
       INNER JOIN item i ON i.id = ii.itemId
       LEFT JOIN category c ON c.id = i.categoryId
       LEFT JOIN item_variation iv ON iv.id = ii.variationId
       WHERE ii.locationId = ?
         AND ii.deletedAt IS NULL
         AND i.deletedAt IS NULL
         AND i.trackInventory = 1
         AND ${ROW_MATCHES_MODE}
       ORDER BY i.name ASC`,
      [locationId]
    )
  },

  // variationId is only meaningful for items whose inventoryMode is VARIATION;
  // pass null (the default) to look up the item-level stock row.
  getStockForItem({ itemId, locationId, variationId = null } = {}) {
    if (!itemId || !locationId) return null
    return (
      db.get(
        `SELECT ii.*, i.name AS itemName, i.trackInventory, i.inventoryMode, i.soldByWeight
         FROM inventory_item ii
         INNER JOIN item i ON i.id = ii.itemId
         WHERE ii.itemId = ? AND ii.locationId = ? AND ii.variationId IS ? AND ii.deletedAt IS NULL
         LIMIT 1`,
        [itemId, locationId, variationId]
      ) ?? null
    )
  },

  getLowStock({ locationId } = {}) {
    if (!locationId) return []
    return db.all(
      `SELECT
         ii.id, ii.locationId, ii.itemId, ii.variationId,
         ii.quantity, ii.minStock, ii.maxStock,
         ii.updatedAt,
         i.name AS itemName, i.cost AS itemCost,
         c.name AS categoryName,
         iv.name AS variationName
       FROM inventory_item ii
       INNER JOIN item i ON i.id = ii.itemId
       LEFT JOIN category c ON c.id = i.categoryId
       LEFT JOIN item_variation iv ON iv.id = ii.variationId
       WHERE ii.locationId = ?
         AND ii.deletedAt IS NULL
         AND i.deletedAt IS NULL
         AND i.isActive = 1
         AND i.trackInventory = 1
         AND ii.minStock IS NOT NULL
         AND ii.quantity <= ii.minStock
         AND ${ROW_MATCHES_MODE}
       ORDER BY ii.quantity ASC`,
      [locationId]
    )
  },

  listMovements({
    itemId = null,
    locationId = null,
    variationId = null,
    type = null,
    limit = 50,
    offset = 0
  } = {}) {
    const clauses = ['im.deletedAt IS NULL']
    const params = []

    if (locationId) {
      clauses.push('im.locationId = ?')
      params.push(locationId)
    }
    if (itemId) {
      clauses.push('im.itemId = ?')
      params.push(itemId)
    }
    if (variationId) {
      clauses.push('im.variationId = ?')
      params.push(variationId)
    }
    if (type) {
      clauses.push('im.type = ?')
      params.push(type)
    }

    const where = clauses.join(' AND ')

    const total = Number(
      db.get(`SELECT COUNT(*) AS n FROM inventory_movement im WHERE ${where}`, params)?.n ?? 0
    )

    const rows = db.all(
      `SELECT
         im.*,
         i.name AS itemName,
         iv.name AS variationName,
         u.name AS createdByName
       FROM inventory_movement im
       INNER JOIN item i ON i.id = im.itemId
       LEFT JOIN item_variation iv ON iv.id = im.variationId
       LEFT JOIN "user" u ON u.id = im.createdById
       WHERE ${where}
       ORDER BY im.createdAt DESC
       LIMIT ? OFFSET ?`,
      [...params, Number(limit), Number(offset)]
    )

    return { movements: rows, total, limit: Number(limit), offset: Number(offset) }
  }
}
