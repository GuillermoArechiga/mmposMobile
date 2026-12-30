// COPY of mmPosApp/src/main/db/services/order.service.js (npm run engine). Do not edit here.
import { roleMay } from './permission.service.js'
import { db } from '../../../../platform/database.js'
import { now, nextVersion, newId } from './serviceUtils.js'
import { calcItemAmounts, getTaxConfig } from './saleAmounts.js'
import { InventoryService } from './inventory.service.js'
import { notifyDisplayChange } from '../../lib/displayChangeEmitter.js'
import { withOrderLock } from './orderLock.js'
import { checkLineQuantity, checkUnitPrice } from '../../../shared/orderEntryLimits.js'

const inventoryService = new InventoryService()

// The outbox holds ONE row per order and every mutation replaces it (below), so
// each payload has to be a complete picture of the order on its own. getById()
// only returns live items, which used to make removals fragile: a removed item
// was only tombstoned in the payload of the very mutation that removed it, and
// any later mutation (another removal, a payment, a status change) queued
// before the sync loop ran overwrote that payload without the tombstone — the
// backend never learned the item was deleted and kept it active. Tombstones are
// therefore re-attached here, for every queue, from the local source of truth.
// Re-sending an already-applied tombstone is a no-op: the backend skips rows
// that aren't newer than what it holds.
export function withItemTombstones(order) {
  const removed = db.all(
    `SELECT * FROM order_item WHERE orderId = ? AND deletedAt IS NOT NULL ORDER BY createdAt ASC`,
    [order.id]
  )
  if (!removed?.length) return order
  const present = new Set((order.items ?? []).map((item) => item.id))
  const tombstones = removed
    .filter((item) => !present.has(item.id))
    .map((item) => ({ ...item, modifiers: [] }))
  return { ...order, items: [...(order.items ?? []), ...tombstones] }
}

// Backstop for every path that writes an order line (POS, local network
// clients, IPC): a scanned barcode must never become a quantity or a price.
export function assertLineValues({ quantity, unitPrice } = {}) {
  if (quantity !== undefined && quantity !== null) {
    const problem = checkLineQuantity(quantity)
    if (problem === 'tooLarge')
      throw new Error('Quantity is too large — check it was not a scanned barcode')
    if (problem) throw new Error('Invalid quantity')
  }
  if (unitPrice !== undefined && unitPrice !== null) {
    const problem = checkUnitPrice(unitPrice)
    if (problem === 'tooLarge')
      throw new Error('Price is too large — check it was not a scanned barcode')
    if (problem) throw new Error('Invalid price')
  }
}

export function queueOrderSync(order) {
  if (!order?.id) return
  const existing = db.get(`SELECT action FROM outbox WHERE id = ? LIMIT 1`, [order.id])
  const action = existing?.action === 'CREATE' ? 'CREATE' : (order._outboxAction ?? 'UPDATE')
  const json = JSON.stringify(withItemTombstones(order))
  // Use the order id as the outbox id so repeated mutations replace the aggregate.
  // If the order was created offline, keep CREATE until the backend accepts it.
  db.run(
    `INSERT INTO outbox (id, tableName, action, payload, retries, createdAt)
     VALUES (?, 'order', ?, ?, 0, ?)
     ON CONFLICT(id) DO UPDATE SET action=excluded.action, payload=excluded.payload, retries=0, createdAt=excluded.createdAt`,
    [order.id, action, json, now()]
  )
}

function queueOrderAuditSync(auditLog) {
  if (!auditLog?.id) return
  db.run(
    `INSERT INTO outbox (id, tableName, action, payload, retries, createdAt)
     VALUES (?, 'order_audit_log', 'CREATE', ?, 0, ?)
     ON CONFLICT(id) DO NOTHING`,
    [auditLog.id, JSON.stringify(auditLog), now()]
  )
}

// Snapshot cost for a new order item — preferring the sold variation's own
// cost override (when set) over the item's catalog cost — so profit
// calculations stay accurate even if the cost changes later.
export function resolveOrderItemCost({ itemId, variationId }) {
  if (variationId) {
    const variation = db.get(`SELECT cost FROM item_variation WHERE id = ?`, [variationId])
    if (variation?.cost != null) return variation.cost
  }
  const catalogItem = db.get(`SELECT cost FROM item WHERE id = ?`, [itemId])
  return catalogItem?.cost ?? null
}

// soldByWeight is item-level only (mutually exclusive with variations —
// see ItemService), so no variation override to check, unlike cost above.
export function resolveOrderItemSoldByWeight(itemId) {
  const catalogItem = db.get(`SELECT soldByWeight FROM item WHERE id = ?`, [itemId])
  return catalogItem?.soldByWeight ? 1 : 0
}

const AUDIT_DIFF_IGNORE_FIELDS = new Set(['updatedAt', 'version'])

function serializeAuditValue(value) {
  if (value === undefined) return null
  return JSON.stringify(value)
}

function parseAuditJson(value, fallback = null) {
  if (!value) return fallback
  try {
    return JSON.parse(value)
  } catch {
    return fallback
  }
}

function buildAuditDiff(before = {}, after = {}) {
  const beforeObj = before ?? {}
  const afterObj = after ?? {}
  const keys = new Set([...Object.keys(beforeObj), ...Object.keys(afterObj)])
  const diff = {}

  for (const key of keys) {
    if (AUDIT_DIFF_IGNORE_FIELDS.has(key)) continue

    const beforeValue = beforeObj[key] ?? null
    const afterValue = afterObj[key] ?? null

    if (JSON.stringify(beforeValue) !== JSON.stringify(afterValue)) {
      diff[key] = { before: beforeValue, after: afterValue }
    }
  }

  return Object.keys(diff).length ? diff : null
}

/** Less than this still owed cannot be charged. The extra millionth absorbs floating-point noise. */
const HALF_CENT = 0.005 + 1e-6

export class OrderService {
  getExistingUser(id) {
    return db.get(`SELECT id FROM "user" WHERE id = ? AND deletedAt IS NULL LIMIT 1`, [id])
  }

  getExistingLocation(id) {
    return db.get(`SELECT id FROM location WHERE id = ? AND deletedAt IS NULL LIMIT 1`, [id])
  }

  getExistingShift(id) {
    return db.get(`SELECT id, locationId FROM shift WHERE id = ? AND deletedAt IS NULL LIMIT 1`, [
      id
    ])
  }

  // A terminal's cached "current shift" can go stale — e.g. a second window
  // left open from before a shift was closed keeps its own in-memory
  // reference, with nothing to invalidate it when the shift changes
  // elsewhere. Rather than trust the caller's shiftId blindly (which used to
  // let orders get silently misattributed to an already-closed shift for
  // hours), fall back to whichever shift is actually OPEN for this location.
  resolveOpenShiftId({ locationId, shiftId }) {
    const provided = db.get(`SELECT status FROM shift WHERE id = ? AND deletedAt IS NULL`, [
      shiftId
    ])
    if (provided?.status === 'OPEN') return shiftId

    const openShift = db.get(
      `SELECT id FROM shift
       WHERE locationId = ? AND status = 'OPEN' AND deletedAt IS NULL
       ORDER BY openedAt DESC LIMIT 1`,
      [locationId]
    )

    if (openShift && openShift.id !== shiftId) {
      console.warn(
        `⚠️ createOrder: shiftId ${shiftId} is not OPEN — using actual open shift ${openShift.id} for location ${locationId} instead`
      )
      return openShift.id
    }

    // No open shift found at all for this location — extremely unlikely
    // since the POS UI requires one before allowing sales, but don't block a
    // live sale over it; keep the caller's value as-is.
    return shiftId
  }

  getExistingTable(id) {
    return db.get(
      `SELECT id, locationId FROM restaurant_table WHERE id = ? AND deletedAt IS NULL LIMIT 1`,
      [id]
    )
  }

  async createOrder({ locationId, userId, userRole, shiftId, tableId }) {
    if (!locationId || !userId || !shiftId) {
      throw new Error('locationId, userId, and shiftId are required')
    }

    const resolvedShiftId = this.resolveOpenShiftId({ locationId, shiftId })

    // One open order per table: a second device that still shows it free gets the one already there. Nothing is
    // awaited between looking and inserting, so two of them cannot both find it free.
    if (tableId) {
      const open = db.get(
        `SELECT id FROM "order"
         WHERE tableId = ? AND status IN ('PENDING', 'IN_PROGRESS', 'SERVED', 'BILLING') AND deletedAt IS NULL
         ORDER BY createdAt DESC LIMIT 1`,
        [tableId]
      )
      if (open) return this.getById(open.id)
    }

    const id = newId()
    const ts = now()

    await db.run(
      `
      INSERT INTO "order" (
        id, locationId, userId, shiftId, tableId,
        status, subtotal, total,
        version, createdAt, updatedAt
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
      [id, locationId, userId, resolvedShiftId, tableId ?? null, 'IN_PROGRESS', 0, 0, 1, ts, ts]
    )

    const order = await this.getById(id)
    this.logOrderAudit({
      orderId: id,
      userId,
      userRole,
      action: 'ORDER_CREATED',
      entityType: 'ORDER',
      entityId: id,
      summary: 'Order created',
      after: this._snapshotOrder(order)
    })
    queueOrderSync({ ...order, _outboxAction: 'CREATE' })
    return order
  }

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
  }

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
  }

  async addItem(data) {
    return withOrderLock(data.orderId, () => this._addItemImpl(data))
  }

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
  }

  async markOrderInProgress(orderId, userId = null, userRole = null) {
    const order = await db.get(`SELECT status, version FROM "order" WHERE id = ?`, [orderId])
    if (!order || !['PENDING', 'SERVED'].includes(order.status)) return

    await db.run(`UPDATE "order" SET status = ?, updatedAt = ?, version = ? WHERE id = ?`, [
      'IN_PROGRESS',
      now(),
      nextVersion(order.version),
      orderId
    ])

    const updated = await db.get(`SELECT * FROM "order" WHERE id = ?`, [orderId])
    this.logOrderAudit({
      orderId,
      userId,
      userRole,
      action: 'ORDER_STATUS_CHANGED',
      entityType: 'ORDER',
      entityId: orderId,
      summary: `Order status changed from ${order.status} to IN_PROGRESS`,
      before: { status: order.status },
      after: { status: updated.status },
      metadata: { source: 'markOrderInProgress' }
    })
  }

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
  }

  async removeDuplicateOrderItems(items = []) {
    if (!items.length) return

    const ts = now()

    for (const item of items) {
      await db.run(
        `UPDATE order_item SET isActive = 0, deletedAt = ?, updatedAt = ?, version = ? WHERE id = ?`,
        [ts, ts, nextVersion(item.version), item.id]
      )
    }
  }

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
  }

  async processInventory({ orderId, itemId, variationId = null, quantity, userId = null }) {
    inventoryService.recordOrderSale({ orderId, itemId, variationId, quantity, userId })
  }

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
  }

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
  }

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
  }

  removeItem(id, opts = {}) {
    // See the comment in updateItem() — not awaited, on purpose.
    const owner = db.get(`SELECT orderId FROM order_item WHERE id = ?`, [id])
    if (!owner) return Promise.reject(new Error('Item not found'))
    return withOrderLock(owner.orderId, () => this._removeItemImpl(id, opts))
  }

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

  // Locked so a cancel and a charge sent at once from two devices cannot both go through.
  async addPayment(data) {
    return withOrderLock(data.orderId, () => this._addPaymentImpl(data))
  }

  async _addPaymentImpl({ orderId, method, amount, userId, userRole }) {
    const order = await this.getById(orderId)
    if (!order) throw new Error('Order not found')
    this._guardClosedOrder(orderId)

    // Cap at the remaining unpaid balance so cash received from the customer
    // is never stored as the charge amount.
    const alreadyPaid = order.payments.reduce((sum, p) => sum + Number(p.amount), 0)
    const remaining = Math.max(0, Number(order.total) - alreadyPaid)
    const safeAmount = Math.min(Number(amount ?? 0), remaining)

    const id = newId()
    const ts = now()

    await db.run(
      `
      INSERT INTO order_payment (id, orderId, method, amount, version, createdAt, updatedAt)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `,
      [id, orderId, method, safeAmount, 1, ts, ts]
    )

    await this.checkIfPaid(orderId)
    const paidOrder = await this.getById(orderId)
    const payment = paidOrder.payments.find((p) => p.id === id)
    this.logOrderAudit({
      orderId,
      userId,
      userRole,
      action: 'PAYMENT_ADDED',
      entityType: 'ORDER_PAYMENT',
      entityId: id,
      summary: `Payment added: ${safeAmount.toFixed(2)} (${method})`,
      before: this._snapshotOrder(order),
      after: this._snapshotOrder(paidOrder),
      metadata: { payment: this._snapshotPayment(payment), requestedAmount: amount, safeAmount }
    })
    queueOrderSync(paidOrder)
    return paidOrder
  }

  async checkIfPaid(orderId) {
    const order = await this.getById(orderId)
    const paid = order.payments.reduce((sum, p) => sum + p.amount, 0)

    // A total can carry fractions of a cent (19.90 + 16% = 23.084) that nobody can pay.
    if (Number(order.total) - paid <= HALF_CENT) {
      const ts = now()
      await db.run(
        `UPDATE "order" SET status = 'PAID', paidAt = ?, updatedAt = ?, version = ? WHERE id = ?`,
        [ts, ts, nextVersion(order.version), orderId]
      )
    }
  }

  // There is no refund in the app, so no change may leave an order asking for less than was already paid on it.
  _assertStillCoversPayments(orderId, { lineId = null, lineTotal = 0, discount } = {}) {
    const paid = db.get(
      `SELECT SUM(amount) AS paid FROM order_payment WHERE orderId = ? AND deletedAt IS NULL`,
      [orderId]
    )?.paid
    if (!paid) return

    const rest = db.get(
      `SELECT SUM(total) AS total FROM order_item
       WHERE orderId = ? AND isActive = 1 AND deletedAt IS NULL AND id IS NOT ?`,
      [orderId, lineId]
    )?.total
    const off =
      discount ?? db.get(`SELECT discount FROM "order" WHERE id = ?`, [orderId])?.discount ?? 0
    const total = Math.max(0, Number(rest ?? 0) + lineTotal - Number(off))
    if (paid - Math.round(total * 100) / 100 > HALF_CENT) {
      throw new Error('The total cannot be less than what was already paid')
    }
  }

  // What a paid or canceled order says it sold is history: a later tax or discount change does not rewrite it.
  async recalculate(orderId) {
    const status = db.get(`SELECT status FROM "order" WHERE id = ? LIMIT 1`, [orderId])?.status
    if (['PAID', 'COMPLETED', 'CANCELED'].includes(status)) return

    const tax = this._getTaxConfig(orderId)
    const ts = now()

    const items = await db.all(
      `SELECT * FROM order_item WHERE orderId = ? AND isActive = 1 AND deletedAt IS NULL`,
      [orderId]
    )

    let subtotal = 0
    let total = 0

    for (const item of items) {
      const modifiersTotal = await this.getOrderItemModifiersTotal(item.id)
      const amounts = this._calcItemAmounts(item.unitPrice, item.quantity, modifiersTotal, tax)

      if (
        Math.abs(amounts.subtotal - Number(item.subtotal)) > 0.001 ||
        Math.abs(amounts.total - Number(item.total)) > 0.001
      ) {
        await db.run(
          `UPDATE order_item SET subtotal = ?, total = ?, taxRate = ?, updatedAt = ?, version = ? WHERE id = ?`,
          [amounts.subtotal, amounts.total, tax.taxRate, ts, nextVersion(item.version), item.id]
        )
      }

      subtotal += amounts.subtotal
      total += amounts.total
    }

    const existing = db.get(`SELECT version, discount FROM "order" WHERE id = ? LIMIT 1`, [orderId])
    const discount = Math.max(0, Number(existing?.discount ?? 0))
    // The lines keep their fractions; what the order asks for is to the cent, so reports add up to what was paid.
    const cents = (amount) => Math.round(amount * 100) / 100
    const taxAmount = cents(cents(total) - cents(subtotal))

    await db.run(
      `UPDATE "order" SET subtotal = ?, tax = ?, total = ?, updatedAt = ?, version = ? WHERE id = ?`,
      [
        cents(subtotal),
        taxAmount,
        cents(Math.max(0, total - discount)),
        now(),
        nextVersion(existing?.version ?? 0),
        orderId
      ]
    )
  }

  async applyDiscount(data) {
    return withOrderLock(data.orderId, () => this._applyDiscountImpl(data))
  }

  async _applyDiscountImpl({ orderId, discount, userRole, userId }) {
    if (!roleMay(userRole, 'discount')) throw new Error('insufficientPermissions')

    const existing = await this.getById(orderId)
    if (!existing) throw new Error('Order not found')
    this._guardClosedOrder(orderId)

    const discountAmount = Math.max(0, Number(discount ?? 0))
    if (discountAmount > Number(existing.discount ?? 0)) {
      this._assertStillCoversPayments(orderId, { discount: discountAmount })
    }
    const ts = now()
    await db.run(`UPDATE "order" SET discount = ?, updatedAt = ?, version = ? WHERE id = ?`, [
      discountAmount,
      ts,
      nextVersion(existing.version),
      orderId
    ])

    await this.recalculate(orderId)
    const updated = await this.getById(orderId)
    this.logOrderAudit({
      orderId,
      userId,
      userRole,
      action: 'DISCOUNT_APPLIED',
      entityType: 'ORDER',
      entityId: orderId,
      summary: discountAmount > 0 ? 'Discount applied' : 'Discount removed',
      before: this._snapshotOrder(existing),
      after: this._snapshotOrder(updated),
      metadata: { discount: discountAmount }
    })
    this._logAdjustmentIfBilling(orderId, userId, 'APPLY_DISCOUNT', { discount: discountAmount })
    queueOrderSync(updated)
    return updated
  }

  async requestBill({ orderId, userId, userRole }) {
    const existing = await this.getById(orderId)
    if (!existing) throw new Error('Order not found')

    const BILLABLE = ['PENDING', 'IN_PROGRESS', 'SERVED']
    if (!BILLABLE.includes(existing.status)) {
      throw new Error('Order cannot be moved to billing in its current state')
    }

    const ts = now()
    await db.run(`UPDATE "order" SET status = 'BILLING', updatedAt = ?, version = ? WHERE id = ?`, [
      ts,
      nextVersion(existing.version),
      orderId
    ])

    const updated = await this.getById(orderId)
    this.logOrderAudit({
      orderId,
      userId,
      userRole,
      action: 'BILL_REQUESTED',
      entityType: 'ORDER',
      entityId: orderId,
      summary: 'Bill requested',
      before: this._snapshotOrder(existing),
      after: this._snapshotOrder(updated)
    })
    queueOrderSync(updated)
    return updated
  }

  getAdjustments(orderId) {
    return db.all(
      `SELECT oa.*, u.name AS userName, u.lastName AS userLastName
       FROM order_adjustment oa
       LEFT JOIN "user" u ON u.id = oa.userId
       WHERE oa.orderId = ?
       ORDER BY oa.createdAt ASC`,
      [orderId]
    )
  }

  getAuditLogs({
    orderId = null,
    locationId = null,
    userId = null,
    action = null,
    startDate = null,
    endDate = null,
    limit = 200
  } = {}) {
    const clauses = []
    const params = []

    if (orderId) {
      clauses.push('oal.orderId = ?')
      params.push(orderId)
    }

    if (locationId) {
      clauses.push('oal.locationId = ?')
      params.push(locationId)
    }

    if (userId) {
      clauses.push('oal.userId = ?')
      params.push(userId)
    }

    if (action) {
      clauses.push('oal.action = ?')
      params.push(action)
    }

    if (startDate) {
      clauses.push('datetime(oal.createdAt) >= datetime(?)')
      params.push(startDate)
    }

    if (endDate) {
      clauses.push('datetime(oal.createdAt) < datetime(?)')
      params.push(endDate)
    }

    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : ''
    const safeLimit = Math.min(Math.max(Number(limit) || 200, 1), 500)

    const rows = db.all(
      `
      SELECT
        oal.*,
        u.name AS userName,
        u.lastName AS userLastName,
        l.name AS locationName,
        rt.name AS tableName
      FROM order_audit_log oal
      LEFT JOIN "user" u ON u.id = oal.userId
      LEFT JOIN location l ON l.id = oal.locationId
      LEFT JOIN restaurant_table rt ON rt.id = oal.tableId
      ${where}
      ORDER BY datetime(oal.createdAt) DESC
      LIMIT ?
      `,
      [...params, safeLimit]
    )

    return rows.map((row) => ({
      ...row,
      userName: `${row.userName ?? ''} ${row.userLastName ?? ''}`.trim() || 'System',
      locationName: row.locationName ?? '-',
      tableName: row.tableName ?? '-',
      before: parseAuditJson(row.beforeJson),
      after: parseAuditJson(row.afterJson),
      diff: parseAuditJson(row.diffJson, {}),
      metadata: parseAuditJson(row.metadata, {})
    }))
  }

  logOrderAudit({
    orderId,
    userId = null,
    userRole = null,
    action,
    entityType,
    entityId = null,
    summary = null,
    before = null,
    after = null,
    metadata = null
  }) {
    if (!orderId || !action || !entityType) return null

    const order = db.get(
      `
      SELECT locationId, shiftId, tableId, userId, subtotal, tax, discount, total
      FROM "order"
      WHERE id = ?
      LIMIT 1
      `,
      [orderId]
    )
    const actorId = userId ?? order?.userId ?? null
    const id = newId()
    const ts = now()
    const diff = buildAuditDiff(before, after)
    const metadataObj = metadata && typeof metadata === 'object' ? { ...metadata } : {}
    const orderTotalBefore =
      metadataObj.orderTotalBefore ??
      (before && Object.prototype.hasOwnProperty.call(before, 'total')
        ? Number(before.total ?? 0)
        : null)
    const orderTotalAfter = metadataObj.orderTotalAfter ?? (order ? Number(order.total ?? 0) : null)

    delete metadataObj.orderTotalBefore
    delete metadataObj.orderTotalAfter
    metadataObj.orderTotal = {
      before: orderTotalBefore,
      after: orderTotalAfter
    }

    const auditLog = {
      id,
      orderId,
      userId: actorId,
      userRole,
      action,
      entityType,
      entityId,
      summary,
      beforeJson: serializeAuditValue(before),
      afterJson: serializeAuditValue(after),
      diffJson: serializeAuditValue(diff),
      metadata: serializeAuditValue(metadataObj),
      locationId: order?.locationId ?? null,
      shiftId: order?.shiftId ?? null,
      tableId: order?.tableId ?? null,
      createdAt: ts
    }

    db.run(
      `
      INSERT INTO order_audit_log (
        id, orderId, userId, userRole, action,
        entityType, entityId, summary,
        beforeJson, afterJson, diffJson, metadata,
        locationId, shiftId, tableId, createdAt
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
      [
        auditLog.id,
        auditLog.orderId,
        auditLog.userId,
        auditLog.userRole,
        auditLog.action,
        auditLog.entityType,
        auditLog.entityId,
        auditLog.summary,
        auditLog.beforeJson,
        auditLog.afterJson,
        auditLog.diffJson,
        auditLog.metadata,
        auditLog.locationId,
        auditLog.shiftId,
        auditLog.tableId,
        auditLog.createdAt
      ]
    )
    queueOrderAuditSync(auditLog)

    // Every real order mutation funnels through here — one hook covers the
    // kitchen/POS secondary displays for create/addItem/updateItem/removeItem/
    // addPayment/applyDiscount/requestBill/updateStatus/markOrderInProgress.
    notifyDisplayChange({ kind: 'both' })

    return id
  }

  _snapshotOrder(order) {
    if (!order) return null
    return {
      id: order.id,
      status: order.status,
      locationId: order.locationId ?? null,
      userId: order.userId ?? null,
      shiftId: order.shiftId ?? null,
      tableId: order.tableId ?? null,
      subtotal: Number(order.subtotal ?? 0),
      tax: Number(order.tax ?? 0),
      discount: Number(order.discount ?? 0),
      total: Number(order.total ?? 0),
      paidAt: order.paidAt ?? null,
      completedAt: order.completedAt ?? null,
      canceledAt: order.canceledAt ?? null,
      cancelReason: order.cancelReason ?? null,
      canceledById: order.canceledById ?? null
    }
  }

  _snapshotOrderItem(item) {
    if (!item) return null
    return {
      id: item.id,
      orderId: item.orderId,
      itemId: item.itemId,
      variationId: item.variationId ?? null,
      name: item.name ?? null,
      variationName: item.variationName ?? null,
      quantity: Number(item.quantity ?? 0),
      unitPrice: Number(item.unitPrice ?? 0),
      subtotal: Number(item.subtotal ?? 0),
      total: Number(item.total ?? 0),
      isActive: Number(item.isActive ?? 0),
      deletedAt: item.deletedAt ?? null,
      modifiers: item.modifiers ?? []
    }
  }

  _snapshotPayment(payment) {
    if (!payment) return null
    return {
      id: payment.id,
      orderId: payment.orderId,
      method: payment.method,
      amount: Number(payment.amount ?? 0),
      paidAt: payment.paidAt ?? null
    }
  }

  // Items can't change once an order is settled: payments are capped at the
  // total at pay time, so a late edit (e.g. a double-tap right after charging)
  // leaves total > payments and the reports disagree on how much was sold.
  // A canceled order already gave its stock back, so another device that still
  // shows it must not charge it, add to it or bring it back.
  _guardClosedOrder(orderId) {
    const status = db.get(`SELECT status FROM "order" WHERE id = ? LIMIT 1`, [orderId])?.status
    if (status === 'PAID' || status === 'COMPLETED') {
      throw new Error('Order is already paid and can no longer be modified.')
    }
    if (status === 'CANCELED') {
      throw new Error('Order was canceled and can no longer be charged or modified.')
    }
  }

  _guardBillingOrder(orderId, userRole) {
    const status = db.get(`SELECT status FROM "order" WHERE id = ? LIMIT 1`, [orderId])?.status
    if (status !== 'BILLING') return
    if (!roleMay(userRole, 'editBilled')) {
      throw new Error('Order is locked for billing. Only managers or admins can modify it.')
    }
  }

  _logAdjustmentIfBilling(orderId, userId, action, details) {
    const status = db.get(`SELECT status FROM "order" WHERE id = ? LIMIT 1`, [orderId])?.status
    if (status !== 'BILLING' || !userId) return
    const id = newId()
    const ts = now()
    db.run(
      `INSERT INTO order_adjustment (id, orderId, userId, action, details, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [id, orderId, userId, action, details ? JSON.stringify(details) : null, ts, ts]
    )
  }

  _getTaxConfig(orderId) {
    const order = db.get(`SELECT locationId FROM "order" WHERE id = ? LIMIT 1`, [orderId])
    return getTaxConfig(order?.locationId)
  }

  _calcItemAmounts(unitPrice, quantity, modifiersTotal, tax) {
    return calcItemAmounts(unitPrice, quantity, modifiersTotal, tax)
  }

  _ensureCancelColumns() {
    try {
      if (!db.get(`SELECT 1 FROM pragma_table_info('order') WHERE name = 'cancelReason'`)) {
        db.run(`ALTER TABLE "order" ADD COLUMN cancelReason TEXT`)
      }
    } catch {
      // column may already exist
    }
    try {
      if (!db.get(`SELECT 1 FROM pragma_table_info('order') WHERE name = 'canceledById'`)) {
        db.run(`ALTER TABLE "order" ADD COLUMN canceledById TEXT`)
      }
    } catch {
      // column may already exist
    }
  }

  async updateStatus(data) {
    return withOrderLock(data.orderId, () => this._updateStatusImpl(data))
  }

  /**
   * Cancels an open order that has no products and no payments, on the system's own account (the shift is closing).
   * Checked under the order's lock, so a product added meanwhile keeps the order. Returns whether it was canceled.
   */
  async cancelIfEmpty(orderId) {
    return withOrderLock(orderId, async () => {
      const order = await this.getById(orderId)
      if (!order || !['PENDING', 'IN_PROGRESS', 'SERVED', 'BILLING'].includes(order.status)) {
        return false
      }
      if (order.items?.length || order.payments?.length) return false
      await this._updateStatusImpl({ orderId, status: 'CANCELED' }, { automatic: true })
      return true
    })
  }

  // `automatic` is never taken from a caller's data: only the app itself may cancel without a manager.
  async _updateStatusImpl(
    { orderId, status, cancelReason, canceledById, cancellerRole, userId, userRole },
    { automatic = false } = {}
  ) {
    this._ensureCancelColumns()

    const existing = await this.getById(orderId)
    if (!existing) throw new Error('Order not found')

    if (status === 'CANCELED') {
      if (!automatic && !roleMay(cancellerRole, 'cancelOrder')) {
        throw new Error('Insufficient permissions to cancel orders')
      }
      if (existing.status === 'PAID' || existing.status === 'COMPLETED') {
        throw new Error('Cannot cancel a paid order')
      }
    } else {
      this._guardClosedOrder(orderId)
      // Only a payment closes an order: no screen or phone asks for these.
      if (status === 'PAID' || status === 'COMPLETED') {
        throw new Error('Only a payment can close an order')
      }
    }

    const ts = now()
    const timestampMap = { COMPLETED: 'completedAt', CANCELED: 'canceledAt' }
    const tsField = timestampMap[status]

    let sql = `UPDATE "order" SET status = ?`
    const params = [status]

    if (tsField) {
      sql += `, ${tsField} = ?`
      params.push(ts)
    }
    if (status === 'CANCELED') {
      if (cancelReason != null) {
        sql += `, cancelReason = ?`
        params.push(cancelReason)
      }
      if (canceledById != null) {
        sql += `, canceledById = ?`
        params.push(canceledById)
      }
    }

    sql += `, updatedAt = ?, version = ? WHERE id = ?`
    params.push(ts, nextVersion(existing.version), orderId)

    await db.run(sql, params)

    if (status === 'CANCELED') {
      inventoryService.restoreOrder(orderId, { userId: userId ?? canceledById ?? null })
    }

    const statusOrder = await this.getById(orderId)
    const actorId = userId ?? canceledById ?? null
    const actorRole = userRole ?? cancellerRole ?? null
    // Pressing "Cocina" again sets the same status: nothing happened worth a line in the history.
    if (existing.status !== status) {
      this.logOrderAudit({
        orderId,
        userId: actorId,
        userRole: actorRole,
        action: status === 'CANCELED' ? 'ORDER_CANCELED' : 'ORDER_STATUS_CHANGED',
        entityType: 'ORDER',
        entityId: orderId,
        summary:
          status === 'CANCELED'
            ? 'Order canceled'
            : `Order status changed from ${existing.status} to ${status}`,
        before: this._snapshotOrder(existing),
        after: this._snapshotOrder(statusOrder),
        metadata: { cancelReason: cancelReason ?? null, canceledById: canceledById ?? null }
      })
    }
    queueOrderSync(statusOrder)
    return statusOrder
  }

  getUpdatedSince(since) {
    return db.all(`SELECT * FROM "order" WHERE updatedAt > ? ORDER BY updatedAt ASC`, [since])
  }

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
  }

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

  calculateEvenSplit(orderId, numWays) {
    if (!orderId) throw new Error('orderId required')
    if (!numWays || numWays < 2) throw new Error('Minimum 2 ways to split')
    const order = db.get(`SELECT total FROM "order" WHERE id = ? AND deletedAt IS NULL`, [orderId])
    if (!order) throw new Error('Order not found')
    const share = Math.floor((order.total / numWays) * 100) / 100
    const lastShare = Math.round((order.total - share * (numWays - 1)) * 100) / 100
    return { total: order.total, numWays, share, lastShare }
  }

  async calculateItemSplit(orderId, groups) {
    if (!orderId) throw new Error('orderId required')
    const order = await this.getById(orderId)
    if (!order) throw new Error('Order not found')

    const priceOf = (items) =>
      items.reduce((sum, i) => {
        const extras = (i.modifiers ?? []).reduce((ms, m) => ms + (m.price ?? 0), 0)
        return sum + ((i.unitPrice ?? 0) + extras) * (i.quantity ?? 1)
      }, 0)
    const menuTotal = priceOf(order.items)
    const round = (amount) => Math.round(amount * 100) / 100

    // Each group owes the same part of the order's total as of its menu prices: tax (inside the prices or on top)
    // and the discount are already in that total.
    return groups.map((g) => {
      const itemsSubtotal = priceOf(order.items.filter((i) => g.itemIds.includes(i.id)))
      const part = menuTotal > 0 ? itemsSubtotal / menuTotal : 0
      return {
        id: g.id,
        name: g.name,
        total: round(Number(order.total ?? 0) * part),
        itemsSubtotal,
        tax: round(Number(order.tax ?? 0) * part)
      }
    })
  }
}
