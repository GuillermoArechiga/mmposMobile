// COPY of mmPosApp/src/main/db/services/order/reading.js (npm run engine). Do not edit here.
import { db } from '../../../../../platform/database.js'

/** Finding orders. */
export const orderReading = {
  async getById(id) {
    const order = await db.get(`SELECT * FROM "order" WHERE id = ? AND deletedAt IS NULL`, [id])
    if (!order) return null

    const items = await db.all(
      `
      SELECT
        oi.*,
        i.name AS name,
        i.trackInventory AS trackInventory,
        i.inventoryMode AS inventoryMode,
        iv.name AS variationName
      FROM order_item oi
      LEFT JOIN item i ON i.id = oi.itemId
      LEFT JOIN item_variation iv ON iv.id = oi.variationId
      WHERE oi.orderId = ? AND oi.deletedAt IS NULL
      ORDER BY oi.createdAt ASC
    `,
      [id]
    )

    for (const item of items) {
      item.modifiers = await db.all(
        `
        SELECT
          oim.*,
          m.name AS name
        FROM order_item_modifier oim
        LEFT JOIN modifier m ON m.id = oim.modifierId
        WHERE oim.orderItemId = ? AND oim.deletedAt IS NULL
        ORDER BY oim.createdAt ASC
      `,
        [item.id]
      )
    }

    const payments = await db.all(
      `SELECT * FROM order_payment WHERE orderId = ? AND deletedAt IS NULL`,
      [id]
    )

    return { ...order, items, payments }
  },

  getUpdatedSince(since) {
    return db.all(`SELECT * FROM "order" WHERE updatedAt > ? ORDER BY updatedAt ASC`, [since])
  },

  /** The open orders of a location, whole (lines and payments). */
  async getActive(locationId) {
    if (!locationId) return []
    const rows = db.all(
      `SELECT id FROM "order"
       WHERE locationId = ? AND deletedAt IS NULL
         AND status IN ('PENDING', 'IN_PROGRESS', 'SERVED', 'BILLING')
       ORDER BY updatedAt ASC`,
      [locationId]
    )
    return (await Promise.all(rows.map(({ id }) => this.getById(id)))).filter(Boolean)
  },

  // Independent of whatever page is mounted (unlike the POS table grid's own
  // order fetch) — drives the always-visible delivery-order notification.
  getActiveDeliveryOrders(locationId) {
    return db.all(
      `SELECT * FROM "order"
       WHERE locationId = ?
         AND deliveryPlatform IS NOT NULL
         AND status IN ('PENDING', 'IN_PROGRESS', 'SERVED', 'BILLING')
         AND deletedAt IS NULL
       ORDER BY createdAt ASC`,
      [locationId]
    )
  }
}
