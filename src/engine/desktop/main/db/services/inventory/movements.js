// COPY of mmPosApp/src/main/db/services/inventory/movements.js (npm run engine). Do not edit here.
import { db } from '../../../../../platform/database.js'
import { now, addToOutbox } from '../serviceUtils.js'
import { dayToIso } from '../../../lib/localDay.js'
import { addMovement } from './addMovement.js'

/** Writing a movement and what it leaves in stock. */
export const stockMovements = {
  // initStock() throws for a combo item, and for a pairing that contradicts the
  // item's inventoryMode (a VARIATION item sold with no variationId, say —
  // there is no way to know which variation to deduct). Neither should reach
  // here in normal use, and neither is a reason to stop a cashier adding an
  // item to an order, so both degrade to "record nothing" rather than failing
  // the sale. The stock row is deliberately NOT invented in that case: an
  // unreachable row would double-count in valuation and low-stock forever.
  _startTrackingAtZero({ itemId, locationId, variationId, userId }) {
    try {
      return this.initStock({ itemId, locationId, variationId, quantity: 0, userId })
    } catch (err) {
      console.error('[inventory] could not start tracking for item', itemId, err.message)
      return null
    }
  },

  _recordMovement({
    itemId,
    locationId,
    variationId = null,
    type,
    quantity,
    reason = null,
    referenceId = null,
    userId = null,
    movementDate = null,
    expectedVersion = null
  }) {
    const existing = this.getStockForItem({ itemId, locationId, variationId })
    if (!existing) return null

    const ts = now()
    const movCreatedAt = movementDate ? dayToIso(movementDate) : ts

    const stockRecord = db.transaction(() => {
      // Re-read inside the transaction: nothing else can write to this row
      // between this check and the UPDATE below (better-sqlite3 transactions
      // run synchronously), so this is a safe optimistic-concurrency guard
      // against a caller (e.g. AdjustModal) whose baseline quantity is stale
      // — a sale, or a background sync from another device, moved the real
      // quantity out from under them since they loaded the screen.
      const current = this.getStockForItem({ itemId, locationId, variationId })
      if (expectedVersion != null && current?.version !== expectedVersion) {
        return { conflict: true, current }
      }

      // previousQuantity/newQuantity are this movement's audit trail, so they
      // have to describe the row the UPDATE below actually mutates. Reading
      // them before the transaction opened left a window for a sync download
      // to land in between and stamp the ledger with a before/after pair that
      // never existed — which is how a run of movements could show
      // "prev 3 → new 2" while the stored quantity was 6.
      const previousQuantity = Number(current?.quantity ?? existing.quantity)
      const newQuantity = previousQuantity + Number(quantity)

      addMovement({
        locationId,
        itemId,
        variationId,
        type,
        quantity,
        previousQuantity,
        newQuantity,
        reason,
        referenceId,
        createdById: userId,
        createdAt: movCreatedAt,
        updatedAt: ts
      })

      db.run(
        `UPDATE inventory_item
         SET quantity = quantity + ?, updatedAt = ?, version = version + 1
         WHERE itemId = ? AND locationId = ? AND variationId IS ? AND deletedAt IS NULL`,
        [quantity, ts, itemId, locationId, variationId]
      )

      const stock = this.getStockForItem({ itemId, locationId, variationId })
      if (stock) addToOutbox('inventory_item', 'UPDATE', stock)

      return stock
    })()

    return stockRecord
  },

  // The one place that decides whether a given (itemId, variationId) pairing is
  // a legal stock row. An item's inventoryMode says where its stock lives, so a
  // row on the other side of that decision is unreachable by every sale — it
  // just sits there double-counting in valuation and low-stock. This is the
  // exact shape scripts/repair-inventory-rows.mjs exists to clean up, so it
  // must be impossible to create in the first place.
  _assertVariationMatchesMode(itemId, variationId) {
    const mode =
      db.get(`SELECT inventoryMode FROM item WHERE id = ? LIMIT 1`, [itemId])?.inventoryMode ??
      'ITEM'

    if (mode === 'VARIATION' && !variationId) {
      throw new Error('This item tracks stock per variation — an item-level stock row is invalid')
    }
    if (mode === 'ITEM' && variationId) {
      throw new Error('This item tracks stock at the item level — a per-variation row is invalid')
    }
  }
}
