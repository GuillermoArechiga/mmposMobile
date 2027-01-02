// COPY of mmPosApp/src/main/db/services/inventory/changes.js (npm run engine). Do not edit here.
import { db } from '../../../../../platform/database.js'
import { now, newId, addToOutbox } from '../serviceUtils.js'
import { addMovement } from './addMovement.js'

/** Stock changed by hand. */
export const stockChanges = {
  // Creates the inventory_item row if it doesn't exist. Idempotent.
  // NOTE: does not rely on an ON CONFLICT upsert — the (locationId, itemId)
  // uniqueness is now enforced by a partial index (WHERE variationId IS NULL)
  // so it can no longer be targeted by name in an ON CONFLICT clause.
  initStock({
    itemId,
    locationId,
    variationId = null,
    quantity = 0,
    minStock = null,
    maxStock = null,
    userId = null,
    reviveRetired = false
  } = {}) {
    if (!itemId || !locationId) throw new Error('itemId and locationId are required')

    // A combo (has an active recipe) carries no stock of its own — selling
    // it deducts ingredient stock instead, so it can never be initialized
    // here regardless of what the caller requests.
    if (this._getActiveRecipe(itemId).length > 0) {
      throw new Error('This item is a combo and cannot track its own stock')
    }

    this._assertVariationMatchesMode(itemId, variationId)

    // quantity is NOT NULL in the schema — a cleared/invalid input from the
    // renderer (null, '', NaN) must be stored as 0, never left to throw a
    // constraint violation or bind a NaN into the insert below.
    const safeQuantity = Number(quantity)
    quantity = Number.isFinite(safeQuantity) && safeQuantity >= 0 ? safeQuantity : 0

    const existing = this.getStockForItem({ itemId, locationId, variationId })
    if (existing) {
      // Thresholds used to be dropped silently whenever the row already
      // existed, so editing them from the item screen looked like it worked
      // and changed nothing. Only non-null values are applied — initStock is
      // also called as a bare "make sure this exists" (with no thresholds) by
      // adjust() and the variation self-heal, and those must not wipe what the
      // user set. Clearing a threshold goes through updateThresholds.
      if (minStock == null && maxStock == null) return existing
      return this.updateThresholds({
        inventoryItemId: existing.id,
        minStock: minStock ?? existing.minStock ?? null,
        maxStock: maxStock ?? existing.maxStock ?? null
      })
    }

    const ts = now()

    // Switching an item between SINGLE and VARIATION keeps the stock rows of
    // the side it leaves. Coming back, the caller (item.service) opts in to
    // reviving that retired row (with its quantity) instead of starting a
    // second counter from zero. Off by default: a row retired for any other
    // reason (e.g. the item became a combo) must not come back with stale stock.
    const retired = !reviveRetired
      ? null
      : db.get(
          `SELECT id FROM inventory_item
       WHERE itemId = ? AND locationId = ? AND variationId IS ? AND deletedAt IS NOT NULL
       ORDER BY updatedAt DESC LIMIT 1`,
          [itemId, locationId, variationId]
        )
    if (retired) {
      return db.transaction(() => {
        db.run(
          `UPDATE inventory_item
              SET deletedAt = NULL, updatedAt = ?, version = version + 1,
                  minStock = COALESCE(?, minStock), maxStock = COALESCE(?, maxStock)
            WHERE id = ?`,
          [ts, minStock, maxStock, retired.id]
        )
        const revived = db.get(`SELECT * FROM inventory_item WHERE id = ?`, [retired.id])
        if (revived) addToOutbox('inventory_item', 'UPDATE', revived)
        return this.getStockForItem({ itemId, locationId, variationId })
      })()
    }

    const id = newId()

    return db.transaction(() => {
      db.run(
        `INSERT INTO inventory_item (
           id, locationId, itemId, variationId,
           quantity, minStock, maxStock,
           avgCost, lastCost,
           version, createdAt, updatedAt
         )
         VALUES (?, ?, ?, ?, ?, ?, ?, NULL, NULL, 1, ?, ?)`,
        [id, locationId, itemId, variationId, quantity, minStock, maxStock, ts, ts]
      )

      if (quantity > 0) {
        addMovement({
          locationId,
          itemId,
          variationId,
          type: 'RESTOCK',
          quantity,
          previousQuantity: 0,
          newQuantity: quantity,
          reason: 'Initial stock',
          createdById: userId,
          updatedAt: ts
        })
      }

      const record = this.getStockForItem({ itemId, locationId, variationId })
      if (record) addToOutbox('inventory_item', 'CREATE', record)
      return record
    })()
  },

  // Single write path for all manual stock changes (RESTOCK, ADJUSTMENT, WASTE, TRANSFER).
  // SALE movements are written directly by order.service.js.
  adjust(change = {}) {
    const { itemId, locationId, variationId = null, type, quantity } = change
    const { userId = null, expectedVersion = null } = change
    if (!itemId || !locationId) throw new Error('itemId and locationId are required')
    if (!['RESTOCK', 'ADJUSTMENT', 'WASTE', 'TRANSFER'].includes(type))
      throw new Error(`Invalid type: ${type}`)
    if (!quantity || quantity === 0) throw new Error('quantity must be non-zero')

    // type is stored on the movement and reports group by it, so a RESTOCK
    // that removes stock (or a WASTE that adds it) silently corrupts every
    // report that trusts the label. ADJUSTMENT and TRANSFER are genuinely
    // signed — a correction or a transfer goes either way — so only the two
    // directional types are constrained.
    if (type === 'RESTOCK' && Number(quantity) < 0)
      throw new Error('A RESTOCK must increase stock — use ADJUSTMENT or WASTE to remove')
    if (type === 'WASTE' && Number(quantity) > 0)
      throw new Error('A WASTE must decrease stock — use ADJUSTMENT or RESTOCK to add')

    // A combo (has an active recipe) carries no stock of its own — selling
    // it deducts ingredient stock instead, so it can never be manually
    // restocked/adjusted here regardless of what the caller requests.
    if (this._getActiveRecipe(itemId).length > 0) {
      throw new Error('This item is a combo and cannot track its own stock')
    }

    // A manual RESTOCK/ADJUSTMENT/WASTE/TRANSFER on an item with no stock
    // row yet just starts tracking it at 0 first — mirrors mmPosBackend's
    // InventoryMovementService#adjust, which auto-creates server-side. This
    // is what lets the Inventory screen's Restock flow work for an item
    // that was never initialized from the Item Edit screen.
    const existing = this.getStockForItem({ itemId, locationId, variationId })
    if (!existing) this.initStock({ itemId, locationId, variationId, quantity: 0, userId })
    else if (expectedVersion != null && existing.version !== expectedVersion) {
      return { conflict: true, current: existing }
    }

    return this._recordMovement(change)
  },

  // Applies many adjustments as one unit. The renderer's batch restock used to
  // loop one IPC call per line, so a failure halfway through left some lines
  // committed, some not, and no way to tell which — with no rollback and no
  // report back. better-sqlite3 nests transactions as savepoints, so the
  // per-adjustment transactions inside still behave correctly.
  adjustMany({ items = [], locationId, reason = null, userId = null } = {}) {
    if (!locationId) throw new Error('locationId is required')
    if (!Array.isArray(items) || items.length === 0) return []

    return db.transaction(() =>
      items.map((entry) => {
        const result = this.adjust({
          itemId: entry.itemId,
          locationId,
          variationId: entry.variationId ?? null,
          type: entry.type ?? 'RESTOCK',
          quantity: entry.quantity,
          reason: entry.reason ?? reason,
          referenceId: entry.referenceId ?? null,
          userId: entry.userId ?? userId,
          movementDate: entry.movementDate ?? null,
          expectedVersion: entry.expectedVersion ?? null
        })

        // A conflict is a silent return, not a throw — surface it as one here
        // so the whole batch rolls back rather than committing partially.
        if (result?.conflict) {
          throw new Error('Stock changed while the batch was being saved — reload and try again')
        }
        return result
      })
    )()
  },

  /** Goods that arrived: every line adds stock today, all of them or none. */
  receive({ items = [], locationId, note = null, userId = null } = {}) {
    if (!Array.isArray(items) || items.length === 0) throw new Error('Invalid quantity')
    const lines = items.map(({ itemId, variationId = null, quantity }) => {
      if (!Number.isFinite(quantity) || quantity <= 0) throw new Error('Invalid quantity')
      this._assertVariationMatchesMode(itemId, variationId)
      return { itemId, variationId, quantity, type: 'RESTOCK' }
    })
    const reason =
      String(note ?? '')
        .trim()
        .slice(0, 200) || null
    return this.adjustMany({ items: lines, locationId, reason, userId })
  },

  updateThresholds({ inventoryItemId, minStock, maxStock, expectedVersion = null } = {}) {
    if (!inventoryItemId) throw new Error('inventoryItemId is required')

    // deletedAt IS NULL matters: without it this happily bumped the version of
    // a retired row, and then getStockForItem (which does filter it) returned
    // null — so nothing was ever queued to the outbox and the local write
    // silently never synced.
    const existing = db.get(`SELECT * FROM inventory_item WHERE id = ? AND deletedAt IS NULL`, [
      inventoryItemId
    ])
    if (!existing) throw new Error('Inventory record not found')

    if (expectedVersion != null && Number(existing.version) !== Number(expectedVersion)) {
      return { conflict: true, current: existing }
    }

    const ts = now()
    db.run(
      `UPDATE inventory_item
       SET minStock = ?, maxStock = ?, updatedAt = ?, version = version + 1
       WHERE id = ?`,
      [minStock ?? null, maxStock ?? null, ts, inventoryItemId]
    )

    const updated = this.getStockForItem({
      itemId: existing.itemId,
      locationId: existing.locationId,
      variationId: existing.variationId ?? null
    })
    if (updated) addToOutbox('inventory_item', 'UPDATE', updated)
    return updated
  }
}
