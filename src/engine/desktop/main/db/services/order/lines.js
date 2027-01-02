// COPY of mmPosApp/src/main/db/services/order/lines.js (npm run engine). Do not edit here.
import { db } from '../../../../../platform/database.js'
import { now, nextVersion, newId } from '../serviceUtils.js'
import { withOrderLock } from '../orderLock.js'
import { inventoryService } from './shared.js'
import {
  assertLineValues,
  resolveOrderItemCost,
  resolveOrderItemSoldByWeight
} from './lineValues.js'
import { queueOrderSync } from './orderSync.js'

/** What is on an order. */
export const orderLines = {
  // A VARIATION product is only ever sold through one of its variations and a
  // SINGLE product never is. Enforced here (not just in the POS UI) so a stale
  // client can't ring up a "base" sale that would carry no variationId and
  // deduct no stock.
  _assertSaleMatchesProductType(itemId, variationId) {
    const row = db.get(`SELECT productType FROM item WHERE id = ? LIMIT 1`, [itemId])
    if (!row) return
    if (row.productType === 'VARIATION' && !variationId) {
      throw new Error('This product is sold by variation — choose a variation')
    }
    if (row.productType === 'SINGLE' && variationId) {
      throw new Error('This product is a single product — it has no variation to sell')
    }
  },

  async addItem(data) {
    return withOrderLock(data.orderId, () => this._addItemImpl(data))
  },

  async _addItemImpl({
    orderId,
    itemId,
    variationId,
    quantity = 1,
    unitPrice,
    modifiers = [],
    userId,
    userRole
  }) {
    assertLineValues({ quantity, unitPrice })
    this._guardClosedOrder(orderId)
    this._guardBillingOrder(orderId, userRole)
    this._assertSaleMatchesProductType(itemId, variationId)
    const orderBefore = await this.getById(orderId)
    const tax = this._getTaxConfig(orderId)
    const existingItems = await this.findMatchingOrderItems({
      orderId,
      itemId,
      variationId,
      modifiers,
      unitPrice
    })

    if (existingItems.length > 0) {
      const [existing, ...duplicates] = existingItems
      const totalQuantity =
        existingItems.reduce((sum, item) => sum + (item.quantity || 0), 0) + quantity

      await this.removeDuplicateOrderItems(duplicates)

      // Not this.updateItem() — we're already inside this order's lock
      // (_addItemImpl is only ever called via addItem's withOrderLock), and
      // updateItem() would try to acquire that same lock and deadlock.
      await this._updateItemImpl({
        id: existing.id,
        quantity: totalQuantity,
        unitPrice,
        inventoryQuantityDelta: quantity,
        userId,
        userRole,
        auditAction: 'ITEM_ADDED',
        auditSummary: 'Item quantity increased from add',
        orderBeforeSnapshot: this._snapshotOrder(orderBefore)
      })

      await this.markOrderInProgress(orderId, userId, userRole)
      return this.getById(orderId)
    }

    const id = newId()
    const ts = now()

    let modifiersTotal = 0
    for (const m of modifiers) modifiersTotal += Number(m.price ?? 0)

    const { subtotal, total } = this._calcItemAmounts(unitPrice, quantity, modifiersTotal, tax)

    const snapshotCost = resolveOrderItemCost({ itemId, variationId })
    const snapshotSoldByWeight = resolveOrderItemSoldByWeight(itemId)

    await db.run(
      `
      INSERT INTO order_item (
        id, orderId, itemId, variationId,
        quantity, unitPrice, cost, taxRate,
        subtotal, total,
        isActive, soldByWeight, version, createdAt, updatedAt
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
      [
        id,
        orderId,
        itemId,
        variationId ?? null,
        quantity,
        unitPrice,
        snapshotCost,
        tax.taxRate,
        subtotal,
        total,
        1,
        snapshotSoldByWeight,
        1,
        ts,
        ts
      ]
    )

    for (const m of modifiers) {
      await db.run(
        `
        INSERT INTO order_item_modifier (
          id, orderItemId, modifierId, action, price,
          version, createdAt, updatedAt
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `,
        [newId(), id, m.modifierId, m.action ?? 'NORMAL', m.price ?? 0, 1, ts, ts]
      )
    }

    await this.processInventory({ orderId, itemId, variationId, quantity, userId })
    await this.recalculate(orderId)
    await this.markOrderInProgress(orderId, userId, userRole)

    const order = await this.getById(orderId)
    const createdItem = order.items.find((item) => item.id === id)
    this.logOrderAudit({
      orderId,
      userId,
      userRole,
      action: 'ITEM_ADDED',
      entityType: 'ORDER_ITEM',
      entityId: id,
      summary: 'Item added to order',
      after: this._snapshotOrderItem(createdItem),
      metadata: {
        itemId,
        variationId: variationId ?? null,
        quantity,
        unitPrice,
        modifiers,
        orderTotalBefore: Number(orderBefore?.total ?? 0)
      }
    })
    this._logAdjustmentIfBilling(orderId, userId, 'ADD_ITEM', { itemId, quantity, unitPrice })
    queueOrderSync(order)
    return order
  },

  async findMatchingOrderItems({ orderId, itemId, variationId, modifiers = [], unitPrice }) {
    const items = await db.all(
      `
      SELECT *
      FROM order_item
      WHERE orderId = ?
        AND itemId = ?
        AND COALESCE(variationId, '') = COALESCE(?, '')
        AND isActive = 1
        AND deletedAt IS NULL
      ORDER BY createdAt ASC
    `,
      [orderId, itemId, variationId ?? null]
    )

    // Variable-price items are re-priced by hand on every add, so a re-add at
    // a different price is a distinct sale, not more of the same line — keep
    // it a separate order_item instead of merging quantity into the old price.
    const catalogItem = await db.get(`SELECT variablePrice FROM item WHERE id = ?`, [itemId])
    const enforcePriceMatch = !!catalogItem?.variablePrice && unitPrice != null

    const targetModifiers = this.normalizeModifierSignature(modifiers)
    const matches = []

    for (const orderItem of items) {
      if (enforcePriceMatch && Number(orderItem.unitPrice) !== Number(unitPrice)) continue

      const existingModifiers = await db.all(
        `
        SELECT modifierId, action, price
        FROM order_item_modifier
        WHERE orderItemId = ? AND deletedAt IS NULL
      `,
        [orderItem.id]
      )

      if (this.normalizeModifierSignature(existingModifiers) === targetModifiers) {
        matches.push(orderItem)
      }
    }

    return matches
  },

  async removeDuplicateOrderItems(items = []) {
    if (!items.length) return

    const ts = now()

    for (const item of items) {
      await db.run(
        `UPDATE order_item SET isActive = 0, deletedAt = ?, updatedAt = ?, version = ? WHERE id = ?`,
        [ts, ts, nextVersion(item.version), item.id]
      )
    }
  },

  normalizeModifierSignature(modifiers = []) {
    return modifiers
      .map((modifier) => ({
        modifierId: modifier.modifierId,
        action: modifier.action ?? 'NORMAL',
        price: Number(modifier.price ?? 0)
      }))
      .sort((a, b) => {
        const aKey = `${a.modifierId}:${a.action}:${a.price}`
        const bKey = `${b.modifierId}:${b.action}:${b.price}`
        return aKey.localeCompare(bKey)
      })
      .map((modifier) => `${modifier.modifierId}:${modifier.action}:${modifier.price}`)
      .join('|')
  },

  async processInventory({ orderId, itemId, variationId = null, quantity, userId = null }) {
    inventoryService.recordOrderSale({ orderId, itemId, variationId, quantity, userId })
  },

  updateItem(data) {
    // Deliberately NOT `await`ed: db.get is synchronous under the hood, and
    // calling it that way keeps this whole method's synchronous portion
    // (lookup + acquiring the lock) running in one tick with no yield point.
    // An `await` here — even on an already-synchronous value — still defers
    // to a microtask, and two rapid order:updateItem IPC calls could then
    // resolve that microtask out of order, acquiring the lock in a
    // different sequence than the calls actually arrived in. That reorder
    // is exactly what let a "+1" click apply against an already-newer
    // quantity and push inventory the wrong way.
    const owner = db.get(`SELECT orderId FROM order_item WHERE id = ?`, [data.id])
    if (!owner) return Promise.reject(new Error('Item not found'))
    return withOrderLock(owner.orderId, () => this._updateItemImpl(data))
  },

  async _updateItemImpl({
    id,
    quantity,
    unitPrice,
    inventoryQuantityDelta,
    userId,
    userRole,
    auditAction = 'ITEM_UPDATED',
    auditSummary = 'Item updated',
    orderBeforeSnapshot = null
  }) {
    assertLineValues({ quantity, unitPrice })
    const existing = await db.get(`SELECT * FROM order_item WHERE id = ?`, [id])
    if (!existing) throw new Error('Item not found')
    this._guardClosedOrder(existing.orderId)
    this._guardBillingOrder(existing.orderId, userRole)
    const orderBefore =
      orderBeforeSnapshot ?? this._snapshotOrder(await this.getById(existing.orderId))

    const ts = now()
    const newQty = quantity ?? existing.quantity
    const newPrice = unitPrice ?? existing.unitPrice
    const quantityDelta = inventoryQuantityDelta ?? newQty - existing.quantity
    const modifiersTotal = await this.getOrderItemModifiersTotal(id)
    const { subtotal, total } = this._calcItemAmounts(
      newPrice,
      newQty,
      modifiersTotal,
      this._getTaxConfig(existing.orderId)
    )
    if (total < Number(existing.total)) {
      this._assertStillCoversPayments(existing.orderId, { lineId: id, lineTotal: total })
    }

    await db.run(
      `UPDATE order_item SET quantity = ?, unitPrice = ?, subtotal = ?, total = ?, updatedAt = ?, version = ? WHERE id = ?`,
      [newQty, newPrice, subtotal, total, ts, nextVersion(existing.version), id]
    )

    if (quantityDelta !== 0) {
      inventoryService.applyOrderQuantityDelta({
        orderId: existing.orderId,
        itemId: existing.itemId,
        variationId: existing.variationId ?? null,
        quantityDelta,
        userId
      })
    }

    await this.recalculate(existing.orderId)
    const order = await this.getById(existing.orderId)
    const updatedItem = order.items.find((item) => item.id === id)
    this.logOrderAudit({
      orderId: existing.orderId,
      userId,
      userRole,
      action: auditAction,
      entityType: 'ORDER_ITEM',
      entityId: id,
      summary: auditSummary,
      before: this._snapshotOrderItem(existing),
      after: this._snapshotOrderItem(updatedItem),
      metadata: { itemId: existing.itemId, orderTotalBefore: Number(orderBefore?.total ?? 0) }
    })
    this._logAdjustmentIfBilling(existing.orderId, userId, 'UPDATE_ITEM', {
      itemId: existing.itemId,
      quantity: newQty
    })
    queueOrderSync(order)
    return order
  },

  async getOrderItemModifiersTotal(orderItemId) {
    const result = await db.get(
      `
      SELECT COALESCE(SUM(price), 0) AS total
      FROM order_item_modifier
      WHERE orderItemId = ? AND deletedAt IS NULL
    `,
      [orderItemId]
    )

    return Number(result?.total ?? 0)
  },

  removeItem(id, opts = {}) {
    // See the comment in updateItem() — not awaited, on purpose.
    const owner = db.get(`SELECT orderId FROM order_item WHERE id = ?`, [id])
    if (!owner) return Promise.reject(new Error('Item not found'))
    return withOrderLock(owner.orderId, () => this._removeItemImpl(id, opts))
  },

  async _removeItemImpl(id, { userId, userRole } = {}) {
    const existing = await db.get(`SELECT * FROM order_item WHERE id = ?`, [id])
    if (!existing) throw new Error('Item not found')
    this._guardClosedOrder(existing.orderId)
    this._guardBillingOrder(existing.orderId, userRole)
    this._assertStillCoversPayments(existing.orderId, { lineId: id })
    const orderBefore = await this.getById(existing.orderId)

    const ts = now()
    await db.run(
      `UPDATE order_item SET isActive = 0, deletedAt = ?, updatedAt = ?, version = ? WHERE id = ?`,
      [ts, ts, nextVersion(existing.version), id]
    )

    // With no line left, everything the order took goes back, whatever today's recipe says.
    const linesLeft = db.get(
      `SELECT 1 FROM order_item WHERE orderId = ? AND deletedAt IS NULL AND isActive = 1 LIMIT 1`,
      [existing.orderId]
    )
    if (linesLeft) {
      inventoryService.reverseOrderSale({
        orderId: existing.orderId,
        itemId: existing.itemId,
        variationId: existing.variationId ?? null,
        quantity: existing.quantity,
        reason: 'Order item removed',
        userId
      })
    } else {
      inventoryService.restoreOrder(existing.orderId, { reason: 'Order item removed', userId })
    }

    await this.recalculate(existing.orderId)
    const updatedOrder = await this.getById(existing.orderId)
    const deletedItem = db.get(`SELECT * FROM order_item WHERE id = ?`, [id])
    this.logOrderAudit({
      orderId: existing.orderId,
      userId,
      userRole,
      action: 'ITEM_REMOVED',
      entityType: 'ORDER_ITEM',
      entityId: id,
      summary: 'Item removed from order',
      before: this._snapshotOrderItem(existing),
      after: this._snapshotOrderItem(deletedItem),
      metadata: {
        itemId: existing.itemId,
        quantity: existing.quantity,
        orderTotalBefore: Number(orderBefore?.total ?? 0)
      }
    })
    this._logAdjustmentIfBilling(existing.orderId, userId, 'REMOVE_ITEM', {
      itemId: existing.itemId,
      quantity: existing.quantity
    })

    // queueOrderSync re-attaches this (and every earlier) removed item as a tombstone.
    queueOrderSync(updatedOrder)

    return updatedOrder
  }
}
