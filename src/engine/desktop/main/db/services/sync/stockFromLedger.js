// COPY of mmPosApp/src/main/db/services/sync/stockFromLedger.js (npm run engine). Do not edit here.
import { db } from '../../../../../platform/database.js'
import { getOutboxTableNames } from './tables.js'

/**
 * A till and the web can each start the stock row of the same product, under two ids. The server's id wins: the
 * local row takes it, with whatever it still has to send. Nothing else points at a stock row's id, and the quantity
 * stays the sum of the movements. Returns the rows that were renamed.
 */
export function adoptServerStockIds(rows = []) {
  const tables = getOutboxTableNames(['inventory_item'])
  const marks = tables.map(() => '?').join(',')

  return rows.filter((row) => {
    if (!row?.id || row.deletedAt) return false
    const local = db.get(
      `SELECT id FROM inventory_item
       WHERE locationId = ? AND itemId = ? AND variationId IS ? AND deletedAt IS NULL AND id <> ?`,
      [row.locationId, row.itemId, row.variationId ?? null, row.id]
    )
    if (!local) return false

    // The server's id may be on a row this till had retired.
    db.run(`DELETE FROM inventory_item WHERE id = ?`, [row.id])
    db.run(`UPDATE inventory_item SET id = ? WHERE id = ?`, [row.id, local.id])
    db.run(
      `UPDATE outbox SET payload = json_set(payload, '$.id', ?)
       WHERE tableName IN (${marks}) AND processedAt IS NULL
         AND json_valid(payload) AND json_extract(payload, '$.id') = ?`,
      [row.id, ...tables, local.id]
    )
    return true
  })
}

/**
 * Re-derives inventory_item.quantity from the movement ledger, for every stock
 * row a just-downloaded batch of inventory_movement rows touches.
 *
 * quantity is derived, never synced (see the inventory_item TABLES entry): the
 * backend arrives at it by applying every movement delta exactly once, and this
 * is the local half of that same rule. InventoryService#_recordMovement already
 * applies the deltas this device writes itself; a movement made on ANOTHER
 * device arrives here as a plain row, and without this it would change no
 * count at all. Summing the whole ledger for the affected scopes (rather than
 * adding just the incoming deltas) makes the write idempotent, so a movement
 * that comes back down after this device uploaded it is not counted twice.
 *
 * Deliberately does NOT bump version or enqueue an outbox row: the value is
 * derived from rows both sides already agree on, so uploading it would only
 * feed a column the backend refuses to read.
 */
export function recomputeQuantitiesFromLedger(movementRows = []) {
  const scopes = new Map()
  for (const row of movementRows) {
    if (!row?.locationId || !row?.itemId) continue
    const variationId = row.variationId ?? null
    scopes.set(`${row.locationId}|${row.itemId}|${variationId}`, {
      locationId: row.locationId,
      itemId: row.itemId,
      variationId
    })
  }
  if (!scopes.size) return

  const update = db.prepare(`
    UPDATE inventory_item
    SET quantity = (
          SELECT COALESCE(SUM(im.quantity), 0)
          FROM inventory_movement im
          WHERE im.locationId = inventory_item.locationId
            AND im.itemId = inventory_item.itemId
            AND im.variationId IS inventory_item.variationId
            AND im.deletedAt IS NULL
        )
    WHERE locationId = ? AND itemId = ? AND variationId IS ? AND deletedAt IS NULL
  `)

  db.transaction(() => {
    for (const { locationId, itemId, variationId } of scopes.values()) {
      update.run(locationId, itemId, variationId)
    }
  })()
}
