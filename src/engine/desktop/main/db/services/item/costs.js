// COPY of mmPosApp/src/main/db/services/item/costs.js (npm run engine). Do not edit here.
import { db } from '../../../../../platform/database.js'
import { now, nextVersion, addToOutbox, newId } from '../serviceUtils.js'
import { getCategory } from './lookups.js'

/** What a product costs, and how that changed. */
export const itemCosts = {
  /** A new cost for one variation, with its history, leaving everything else as it is. False when it already is that. */
  updateVariationCost({ itemId, variationId, cost }, ctx = {}) {
    const existing = this.getById(itemId)
    const variation = existing?.variations.find((v) => v.id === variationId)
    if (!variation) throw new Error('Variation not found')
    if (!this._costChanged(variation.cost, cost)) return false

    const ts = now()
    const next = { ...variation, cost, version: nextVersion(variation.version), updatedAt: ts }
    const item = {
      ...existing,
      variations: existing.variations.map((v) => (v.id === variationId ? next : v)),
      version: nextVersion(existing.version),
      deviceId: ctx.deviceId ?? existing.deviceId,
      updatedAt: ts
    }

    db.transaction(() => {
      db.run(`UPDATE item_variation SET cost = ?, version = ?, updatedAt = ? WHERE id = ?`, [
        cost,
        next.version,
        ts,
        variationId
      ])
      db.run(`UPDATE item SET version = ?, updatedAt = ? WHERE id = ?`, [item.version, ts, itemId])
      this._recordCostChange({ itemId, variationId, previousCost: variation.cost ?? null, cost })
      const forSync = { ...item }
      delete forSync.printerId
      addToOutbox('item', 'UPDATE', { ...forSync, category: getCategory(item.categoryId) })
    })()
    return true
  },

  // Records a cost change locally (instant history, works offline) and queues
  // the row for the backend, which upserts it by id — no duplicates.
  _recordCostChange({ itemId, variationId = null, previousCost, cost }) {
    const ts = now()
    const row = {
      id: newId(),
      businessId: null, // backend fills in the syncing user's business
      itemId,
      variationId,
      cost: cost ?? null,
      previousCost: previousCost ?? null,
      source: 'SYNC',
      changedById: null,
      deletedAt: null,
      createdAt: ts,
      updatedAt: ts
    }
    db.run(
      `INSERT INTO item_cost_history
        (id, businessId, itemId, variationId, cost, previousCost, source, changedById, deletedAt, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        row.id,
        row.businessId,
        row.itemId,
        row.variationId,
        row.cost,
        row.previousCost,
        row.source,
        row.changedById,
        row.deletedAt,
        row.createdAt,
        row.updatedAt
      ]
    )
    addToOutbox('item_cost_history', 'CREATE', row)
  },

  _costChanged(previousCost, nextCost) {
    const prev = previousCost === null || previousCost === undefined ? null : Number(previousCost)
    const next = nextCost === null || nextCost === undefined ? null : Number(nextCost)
    return prev !== next
  },

  getCostHistory(itemId) {
    if (!itemId) throw new Error('Item ID required')
    return db.all(
      `SELECT * FROM item_cost_history
       WHERE itemId = ? AND deletedAt IS NULL
       ORDER BY datetime(createdAt) DESC`,
      [itemId]
    )
  },

  // Soft-deletes a bad cost entry locally and queues the DELETE for the
  // backend, which tombstones it so every device converges.
  deleteCostHistory(id) {
    if (!id) throw new Error('Cost history ID required')

    const existing = db.get(`SELECT * FROM item_cost_history WHERE id = ? LIMIT 1`, [id])
    if (!existing || existing.deletedAt) throw new Error('Cost entry not found')

    const ts = now()
    const tx = db.transaction(() => {
      db.run(`UPDATE item_cost_history SET deletedAt = ?, updatedAt = ? WHERE id = ?`, [ts, ts, id])
      addToOutbox('item_cost_history', 'DELETE', { ...existing, deletedAt: ts, updatedAt: ts })
    })
    tx()
    return true
  }
}
