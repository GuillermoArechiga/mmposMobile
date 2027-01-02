// COPY of mmPosApp/src/main/db/services/inventory/orders.js (npm run engine). Do not edit here.
import { db } from '../../../../../platform/database.js'

/** What orders take from stock and give back. */
export const stockOrders = {
  // Resolves which variationId (if any) actually applies for stock purposes.
  // An item stays scoped to its single item-level counter (variationId=null)
  // unless it has been explicitly switched to VARIATION inventory mode — this
  // is what keeps every existing item's behavior byte-for-byte unchanged.
  _getOrderContext({ orderId, itemId, variationId = null, userId = null }) {
    const item = db.get(`SELECT trackInventory, inventoryMode FROM item WHERE id = ? LIMIT 1`, [
      itemId
    ])
    if (!item?.trackInventory) return null

    const effectiveVariationId = item.inventoryMode === 'VARIATION' ? (variationId ?? null) : null

    const order = db.get(`SELECT locationId, userId FROM "order" WHERE id = ? LIMIT 1`, [orderId])
    if (!order?.locationId) return null

    // A tracked item with no counter yet starts tracking at 0 right here
    // rather than silently selling untracked — the old `if (!stock) return
    // null` recorded no movement and no deduction at all, so the sale left
    // no trace anywhere and the item sat at its phantom quantity forever.
    // Same thing adjust() already does for a manual restock.
    const stock =
      this.getStockForItem({
        itemId,
        locationId: order.locationId,
        variationId: effectiveVariationId
      }) ??
      this._startTrackingAtZero({
        itemId,
        locationId: order.locationId,
        variationId: effectiveVariationId,
        userId: userId ?? order.userId ?? null
      })
    if (!stock) return null

    return {
      itemId,
      variationId: effectiveVariationId,
      locationId: order.locationId,
      userId: userId ?? order.userId ?? null,
      stock
    }
  },

  _getNetOrderMovementQuantity({ orderId, itemId, variationId = null }) {
    return Number(
      db.get(
        `SELECT COALESCE(SUM(quantity), 0) AS quantity
         FROM inventory_movement
         WHERE itemId = ?
           AND variationId IS ?
           AND referenceId = ?
           AND deletedAt IS NULL`,
        [itemId, variationId, orderId]
      )?.quantity ?? 0
    )
  },

  // A combo item (has active item_recipe rows) never carries its own stock —
  // selling/reversing it fans out to each ingredient instead. Ingredients are
  // guaranteed to be plain stocked items (an ingredient can't itself have a
  // recipe — enforced in item.service.js), so this fan-out is always a flat
  // loop, never recursive.
  _getActiveRecipe(itemId) {
    return db.all(
      `SELECT ingredientId, ingredientVariationId, quantity
       FROM item_recipe
       WHERE itemId = ? AND deletedAt IS NULL`,
      [itemId]
    )
  },

  /** Runs `change` on what is really taken from stock: every ingredient of a combo, or the product itself. */
  _eachIngredient({ itemId, variationId, quantity }, change) {
    const recipe = this._getActiveRecipe(itemId)
    if (!recipe.length) return change({ itemId, variationId, quantity })
    return recipe.map((ingredient) =>
      change({
        itemId: ingredient.ingredientId,
        variationId: ingredient.ingredientVariationId ?? null,
        quantity: Number(ingredient.quantity) * Number(quantity)
      })
    )
  },

  recordOrderSale({ orderId, itemId, variationId = null, quantity, userId = null } = {}) {
    if (!orderId || !itemId || !quantity || quantity <= 0) return null

    return this._eachIngredient({ itemId, variationId, quantity }, (part) =>
      this._deductOne({ orderId, userId, ...part })
    )
  },

  _deductOne({ orderId, itemId, variationId, quantity, userId }) {
    const context = this._getOrderContext({ orderId, itemId, variationId, userId })
    if (!context) return null

    return this._recordMovement({
      itemId,
      locationId: context.locationId,
      variationId: context.variationId,
      type: 'SALE',
      quantity: -Math.abs(Number(quantity)),
      referenceId: orderId,
      userId: context.userId
    })
  },

  reverseOrderSale({
    orderId,
    itemId,
    variationId = null,
    quantity,
    reason = 'Order quantity reduced',
    userId = null
  } = {}) {
    if (!orderId || !itemId || !quantity || quantity <= 0) return null

    return this._eachIngredient({ itemId, variationId, quantity }, (part) =>
      this._restoreOne({ orderId, reason, userId, ...part })
    )
  },

  /**
   * Gives back everything the order still has out of stock, read from its own movements, so a recipe or an inventory
   * mode changed since the sale cannot alter the amount. The server's restoreOrderStock does the same. Safe to repeat.
   */
  restoreOrder(orderId, { reason = 'Order canceled', userId = null } = {}) {
    const taken = db.all(
      `SELECT itemId, variationId, locationId, SUM(quantity) AS net
       FROM inventory_movement
       WHERE referenceId = ? AND deletedAt IS NULL
       GROUP BY itemId, variationId, locationId`,
      [orderId]
    )

    return taken
      .filter((row) => Number(row.net) < 0)
      .map((row) =>
        this._recordMovement({
          itemId: row.itemId,
          locationId: row.locationId,
          variationId: row.variationId ?? null,
          type: 'ADJUSTMENT',
          quantity: -Number(row.net),
          reason,
          referenceId: orderId,
          userId
        })
      )
  },

  _restoreOne({ orderId, itemId, variationId, quantity, reason, userId }) {
    // Stock is given back to wherever the sale actually took it from, which is
    // not always where a sale would go today: an item switched between SINGLE and
    // VARIATION after the line was rung up now resolves to the other counter, and
    // would otherwise never get its units back. So try the counter the current
    // mode points at first, then the one the line itself names, then the item
    // level — and restore at the first that really has consumed stock.
    const item = db.get(`SELECT trackInventory, inventoryMode FROM item WHERE id = ? LIMIT 1`, [
      itemId
    ])
    if (!item?.trackInventory) return null
    const order = db.get(`SELECT locationId, userId FROM "order" WHERE id = ? LIMIT 1`, [orderId])
    if (!order?.locationId) return null

    const current = item.inventoryMode === 'VARIATION' ? (variationId ?? null) : null
    const candidates = [...new Set([current, variationId ?? null, null])]

    for (const candidate of candidates) {
      const netMovement = this._getNetOrderMovementQuantity({
        orderId,
        itemId,
        variationId: candidate
      })
      const consumedQuantity = Math.abs(Math.min(0, netMovement))
      const quantityToRestore = Math.min(Math.abs(Number(quantity)), consumedQuantity)
      if (quantityToRestore <= 0) continue

      const restored = this._recordMovement({
        itemId,
        locationId: order.locationId,
        variationId: candidate,
        type: 'ADJUSTMENT',
        quantity: quantityToRestore,
        reason,
        referenceId: orderId,
        userId: userId ?? order.userId ?? null
      })
      if (restored) return restored
    }

    return null
  },

  applyOrderQuantityDelta({
    orderId,
    itemId,
    variationId = null,
    quantityDelta,
    userId = null
  } = {}) {
    const delta = Number(quantityDelta ?? 0)
    if (delta > 0)
      return this.recordOrderSale({ orderId, itemId, variationId, quantity: delta, userId })
    if (delta < 0) {
      return this.reverseOrderSale({
        orderId,
        itemId,
        variationId,
        quantity: Math.abs(delta),
        reason: 'Order quantity reduced',
        userId
      })
    }
    return null
  }
}
