// COPY of mmPosApp/src/main/db/services/inventory.service.js (npm run engine). Do not edit here.
import { db } from '../../../../platform/database.js'
import { now, newId, addToOutbox } from './serviceUtils.js'
import { dayToIso } from '../../lib/localDay.js'

export class InventoryService {
  // ── Queries ──────────────────────────────────────────────────────────────────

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
         -- Excludes stock rows that contradict the item's inventoryMode. Such a
         -- row is unreachable by every sale, so counting it double-counts the
         -- item; new ones can no longer be created (see
         -- InventoryService#_assertVariationMatchesMode) but installs
         -- predating that guard may still hold some.
         AND (
           CASE WHEN i.inventoryMode = 'VARIATION'
                THEN ii.variationId IS NOT NULL
                ELSE ii.variationId IS NULL
           END
         )
       ORDER BY i.name ASC`,
      [locationId]
    )
  }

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
  }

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
         -- Excludes stock rows that contradict the item's inventoryMode. Such a
         -- row is unreachable by every sale, so counting it double-counts the
         -- item; new ones can no longer be created (see
         -- InventoryService#_assertVariationMatchesMode) but installs
         -- predating that guard may still hold some.
         AND (
           CASE WHEN i.inventoryMode = 'VARIATION'
                THEN ii.variationId IS NOT NULL
                ELSE ii.variationId IS NULL
           END
         )
       ORDER BY ii.quantity ASC`,
      [locationId]
    )
  }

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

  // ── Writes ───────────────────────────────────────────────────────────────────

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
  }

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
  }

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
  }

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
    const movId = newId()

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

      db.run(
        `INSERT INTO inventory_movement (
           id, locationId, itemId, variationId,
           type, quantity, previousQuantity, newQuantity, reason, referenceId, createdById,
           version, createdAt, updatedAt
         )
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
        [
          movId,
          locationId,
          itemId,
          variationId,
          type,
          quantity,
          previousQuantity,
          newQuantity,
          reason,
          referenceId,
          userId ?? null,
          movCreatedAt,
          ts
        ]
      )

      db.run(
        `UPDATE inventory_item
         SET quantity = quantity + ?, updatedAt = ?, version = version + 1
         WHERE itemId = ? AND locationId = ? AND variationId IS ? AND deletedAt IS NULL`,
        [quantity, ts, itemId, locationId, variationId]
      )

      const movement = db.get(`SELECT * FROM inventory_movement WHERE id = ?`, [movId])
      const stock = this.getStockForItem({ itemId, locationId, variationId })

      if (movement) addToOutbox('inventory_movement', 'CREATE', movement)
      if (stock) addToOutbox('inventory_item', 'UPDATE', stock)

      return stock
    })()

    return stockRecord
  }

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
  }

  recordOrderSale({ orderId, itemId, variationId = null, quantity, userId = null } = {}) {
    if (!orderId || !itemId || !quantity || quantity <= 0) return null

    const recipe = this._getActiveRecipe(itemId)
    if (recipe.length > 0) {
      return recipe.map((ingredient) =>
        this._deductOne({
          orderId,
          itemId: ingredient.ingredientId,
          variationId: ingredient.ingredientVariationId ?? null,
          quantity: Number(ingredient.quantity) * Number(quantity),
          userId
        })
      )
    }

    return this._deductOne({ orderId, itemId, variationId, quantity, userId })
  }

  _deductOne({ orderId, itemId, variationId = null, quantity, userId = null } = {}) {
    if (!orderId || !itemId || !quantity || quantity <= 0) return null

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
  }

  reverseOrderSale({
    orderId,
    itemId,
    variationId = null,
    quantity,
    reason = 'Order quantity reduced',
    userId = null
  } = {}) {
    if (!orderId || !itemId || !quantity || quantity <= 0) return null

    const recipe = this._getActiveRecipe(itemId)
    if (recipe.length > 0) {
      return recipe.map((ingredient) =>
        this._restoreOne({
          orderId,
          itemId: ingredient.ingredientId,
          variationId: ingredient.ingredientVariationId ?? null,
          quantity: Number(ingredient.quantity) * Number(quantity),
          reason,
          userId
        })
      )
    }

    return this._restoreOne({ orderId, itemId, variationId, quantity, reason, userId })
  }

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
  }

  _restoreOne({
    orderId,
    itemId,
    variationId = null,
    quantity,
    reason = 'Order quantity reduced',
    userId = null
  } = {}) {
    if (!orderId || !itemId || !quantity || quantity <= 0) return null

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
  }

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
        const movId = newId()
        db.run(
          `INSERT INTO inventory_movement (
             id, locationId, itemId, variationId,
             type, quantity, previousQuantity, newQuantity, reason, referenceId, createdById,
             version, createdAt, updatedAt
           )
           VALUES (?, ?, ?, ?, 'RESTOCK', ?, 0, ?, 'Initial stock', NULL, ?, 1, ?, ?)`,
          [movId, locationId, itemId, variationId, quantity, quantity, userId ?? null, ts, ts]
        )
        const movement = db.get(`SELECT * FROM inventory_movement WHERE id = ?`, [movId])
        if (movement) addToOutbox('inventory_movement', 'CREATE', movement)
      }

      const record = this.getStockForItem({ itemId, locationId, variationId })
      if (record) addToOutbox('inventory_item', 'CREATE', record)
      return record
    })()
  }

  // Single write path for all manual stock changes (RESTOCK, ADJUSTMENT, WASTE, TRANSFER).
  // SALE movements are written directly by order.service.js.
  adjust({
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
  } = {}) {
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

    return this._recordMovement({
      itemId,
      locationId,
      variationId,
      type,
      quantity,
      reason,
      referenceId,
      userId,
      movementDate,
      expectedVersion
    })
  }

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
  }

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
  }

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
