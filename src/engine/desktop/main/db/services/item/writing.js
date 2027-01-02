// COPY of mmPosApp/src/main/db/services/item/writing.js (npm run engine). Do not edit here.
import { db } from '../../../../../platform/database.js'
import { now, toDbBool, nextVersion, addToOutbox, newId } from '../serviceUtils.js'
import { photoIdFrom } from '../photo.service.js'
import { inventoryService, getCategory } from './lookups.js'
import { _hasActiveVariations, _resolveProductType, _deriveInventoryMode } from './productType.js'
import { assertSkuBarcodeUnique, _ownCodes } from './codes.js'

/** Creating and changing products. */
export const itemWriting = {
  create(input, ctx = {}) {
    const name = input?.name?.trim()
    if (!name) throw new Error('Item name is required')

    // Deleted rows count too: the server keeps names unique across them, so
    // creating over one would save here and then be rejected on every sync.
    const duplicate = db.get(
      `SELECT id FROM item WHERE LOWER(name) = LOWER(?) AND archivedAt IS NULL LIMIT 1`,
      [name]
    )
    if (duplicate) throw new Error('Item name already exists')

    const sku = input.sku?.trim() || null
    const barcode = input.barcode?.trim() || null
    assertSkuBarcodeUnique({ sku, barcode })

    const variationInputs = (input.variations || []).map((v) => ({
      ...v,
      sku: v.sku?.trim() || null,
      barcode: v.barcode?.trim() || null
    }))

    const productType = _resolveProductType(
      input.productType,
      null,
      _hasActiveVariations(variationInputs.map((v) => ({ isActive: v.isActive ?? 1 })))
    )
    const isVariationType = productType === 'VARIATION'

    // Variable price (keyed in at checkout) can't coexist with real
    // per-variation pricing — see the matching guard in applyChange/update.
    // A SINGLE item ignores whatever variations it carries, so only a
    // VARIATION item is constrained.
    if (toDbBool(input.variablePrice, 0) && isVariationType) {
      throw new Error('This item has a variable price and cannot have variations')
    }

    // Sold-by-weight is a third, mutually exclusive pricing model — same
    // reasoning as variablePrice above (price/cost are per-kg, not per-unit,
    // so per-variation pricing and a keyed-in price make no sense here).
    if (toDbBool(input.soldByWeight, 0) && isVariationType) {
      throw new Error('This item is sold by weight and cannot have variations')
    }
    if (toDbBool(input.variablePrice, 0) && toDbBool(input.soldByWeight, 0)) {
      throw new Error('An item cannot be both variable price and sold by weight')
    }

    const seenSkus = _ownCodes(productType, sku)
    const seenBarcodes = _ownCodes(productType, barcode)
    for (const v of variationInputs) {
      if (v.sku) {
        const key = v.sku.toLowerCase()
        if (seenSkus.has(key)) throw new Error('SKU already exists')
        seenSkus.add(key)
      }
      if (v.barcode) {
        const key = v.barcode.toLowerCase()
        if (seenBarcodes.has(key)) throw new Error('Barcode already exists')
        seenBarcodes.add(key)
      }
      assertSkuBarcodeUnique({ sku: v.sku, barcode: v.barcode })
    }

    const timestamp = now()

    const item = {
      id: newId(),
      categoryId: input.categoryId ?? null,
      name: input.name,
      price: input.price ?? 0,
      cost: input.cost ?? null,
      taxRate: input.taxRate ?? null,
      sku,
      barcode,
      isActive: 1,
      trackInventory: toDbBool(input.trackInventory, 0),
      // Derived, never taken from the client — see _deriveInventoryMode.
      productType,
      inventoryMode: _deriveInventoryMode(productType),
      variablePrice: toDbBool(input.variablePrice, 0),
      soldByWeight: toDbBool(input.soldByWeight, 0),
      // Empty = visible everywhere (the default). Kept as a real array at
      // the JS-object level throughout — _upsertItem serializes it to JSON
      // text only at the actual SQL bind, since SQLite has no array type.
      locationIds: Array.isArray(input.locationIds) ? input.locationIds : [],
      printerId: input.printerId ?? null, // local-only, not synced
      photoId: photoIdFrom(input),
      version: 1,
      deviceId: ctx.deviceId ?? null,
      deletedAt: null,
      createdAt: timestamp,
      updatedAt: timestamp
    }

    const variations = variationInputs.map((v) => ({
      id: newId(),
      itemId: item.id,
      name: v.name,
      price: v.price ?? 0,
      cost: v.cost ?? null,
      isActive: 1,
      sku: v.sku,
      barcode: v.barcode,
      photoId: photoIdFrom(v),
      version: 1,
      deviceId: ctx.deviceId ?? null,
      deletedAt: null,
      createdAt: timestamp,
      updatedAt: timestamp
    }))

    const tx = db.transaction(() => {
      this._upsertItem(item)
      for (const v of variations) this._upsertVariation(v)

      const itemForSync = { ...item }
      delete itemForSync.printerId
      addToOutbox('item', 'CREATE', {
        ...itemForSync,
        category: getCategory(item.categoryId),
        variations,
        modifiers: [],
        recipes: [],
        inventoryItems: [],
        inventoryMovements: []
      })

      if (item.cost != null) {
        this._recordCostChange({ itemId: item.id, previousCost: null, cost: item.cost })
      }

      // A VARIATION product keeps its stock on its variations (created once they
      // exist), so there is no item-level counter to start here.
      if (item.trackInventory && input.locationId && item.productType !== 'VARIATION') {
        inventoryService.initStock({
          itemId: item.id,
          locationId: input.locationId,
          quantity: input.initialQty ?? 0,
          minStock: input.minStock ?? null,
          maxStock: input.maxStock ?? null,
          userId: input.userId ?? null
        })
      }
    })

    tx()
    return { ...item, variations }
  },

  applyChange(payload, ctx = {}) {
    if (!payload?.id) throw new Error('Item ID required')

    const timestamp = now()
    const existing = this.getById(payload.id)
    if (existing?.archivedAt) throw new Error('Item not found')

    const item = {
      ...existing,
      ...payload,
      categoryId: payload.categoryId ?? null,
      price: Number(payload.price ?? existing?.price ?? 0),
      cost: payload.cost ?? existing?.cost ?? null,
      taxRate: payload.taxRate ?? existing?.taxRate ?? null,
      sku: (payload.sku ?? existing?.sku)?.trim() || null,
      barcode: (payload.barcode ?? existing?.barcode)?.trim() || null,
      isActive: toDbBool(payload.isActive, existing?.isActive ?? 1),
      trackInventory: toDbBool(payload.trackInventory, existing?.trackInventory ?? 0),
      variablePrice: toDbBool(payload.variablePrice, existing?.variablePrice ?? 0),
      soldByWeight: toDbBool(payload.soldByWeight, existing?.soldByWeight ?? 0),
      // Empty = visible everywhere (the default).
      locationIds: Array.isArray(payload.locationIds)
        ? payload.locationIds
        : (existing?.locationIds ?? []),
      version: nextVersion(existing?.version ?? payload.version ?? 1),
      deviceId: ctx.deviceId ?? payload.deviceId ?? existing?.deviceId ?? null,
      // An explicit null clears it (re-enabling a product); undefined keeps it.
      deletedAt:
        payload.deletedAt !== undefined ? payload.deletedAt : (existing?.deletedAt ?? null),
      createdAt: payload.createdAt ?? existing?.createdAt ?? timestamp,
      updatedAt: timestamp
    }

    // Only validate fields that actually changed vs. what's already stored —
    // re-saving an item untouched (e.g. renaming it) must never fail because
    // of pre-existing duplicate data elsewhere in the catalog it isn't touching.
    assertSkuBarcodeUnique({
      sku: item.sku !== (existing?.sku ?? null) ? item.sku : null,
      barcode: item.barcode !== (existing?.barcode ?? null) ? item.barcode : null,
      excludeItemId: item.id
    })

    const existingVariationsById = new Map((existing?.variations || []).map((v) => [v.id, v]))
    const variations = (payload.variations || existing?.variations || []).map((v) => ({
      ...v,
      sku: v.sku?.trim() || null,
      barcode: v.barcode?.trim() || null
    }))

    const ownType = _resolveProductType(
      payload.productType,
      existing?.productType,
      _hasActiveVariations(variations)
    )
    const seenSkus = _ownCodes(ownType, item.sku)
    const seenBarcodes = _ownCodes(ownType, item.barcode)
    for (const v of variations) {
      const prior = v.id ? existingVariationsById.get(v.id) : null
      const skuChanged = (prior?.sku ?? null) !== v.sku
      const barcodeChanged = (prior?.barcode ?? null) !== v.barcode

      if (v.sku) {
        const key = v.sku.toLowerCase()
        if (skuChanged) {
          if (seenSkus.has(key)) throw new Error('SKU already exists')
          assertSkuBarcodeUnique({ sku: v.sku, excludeItemId: item.id, excludeVariationId: v.id })
        }
        seenSkus.add(key)
      }
      if (v.barcode) {
        const key = v.barcode.toLowerCase()
        if (barcodeChanged) {
          if (seenBarcodes.has(key)) throw new Error('Barcode already exists')
          assertSkuBarcodeUnique({
            barcode: v.barcode,
            excludeItemId: item.id,
            excludeVariationId: v.id
          })
        }
        seenBarcodes.add(key)
      }
    }

    const modifiers =
      payload.modifiers !== undefined ? payload.modifiers : existing?.modifiers || []
    const recipes = payload.recipes !== undefined ? payload.recipes : existing?.recipes || []

    this._assertValidRecipes(item.id, recipes)

    // A combo carries no stock of its own — selling it deducts ingredient
    // stock instead (see inventory.service.js's recordOrderSale). Force
    // trackInventory off regardless of what the payload requested.
    const willBeCombo = recipes.some((r) => r.ingredientId && !r.deletedAt)
    if (willBeCombo) item.trackInventory = 0

    // Variable price (keyed in at checkout) and a combo recipe are both
    // mutually exclusive with real variations — each carries its own price
    // model that can't coexist with per-variation pricing. Guard here too
    // (not just in the UI) so a stale client or direct sync payload can
    // never write this combination to the database.
    const hasActiveVariationsIncoming = _hasActiveVariations(variations)

    // productType is the user's explicit choice; inventoryMode follows from it
    // and is derived here rather than trusted from the payload. It decides
    // which stock row a sale resolves to (see inventory.service.js's
    // _getOrderContext), so it must never disagree with productType.
    item.productType = _resolveProductType(
      payload.productType,
      existing?.productType,
      hasActiveVariationsIncoming
    )
    item.inventoryMode = _deriveInventoryMode(item.productType)
    const isVariationType = item.productType === 'VARIATION'

    // A SINGLE item keeps any variation rows it has (nothing is deleted when
    // the user switches type) but they are inert, so only a VARIATION item
    // is constrained by the variation-incompatible pricing models below.
    if (item.variablePrice && isVariationType) {
      throw new Error('This item has a variable price and cannot have variations')
    }
    if (item.soldByWeight && isVariationType) {
      throw new Error('This item is sold by weight and cannot have variations')
    }
    if (item.variablePrice && item.soldByWeight) {
      throw new Error('An item cannot be both variable price and sold by weight')
    }
    if (willBeCombo && isVariationType) {
      throw new Error('This item is a combo and cannot have variations')
    }

    // Every location this item has ever carried stock at, on either side of
    // the SINGLE/VARIATION split. Stock rows are never deleted when the type
    // changes (the user wants all data kept) — the rows that don't match the
    // current mode are simply excluded by inventory.service.js — so the rows
    // belonging to the mode being switched to are (re)created or revived below.
    const trackedLocationIds =
      item.trackInventory && !willBeCombo
        ? db
            .all(`SELECT DISTINCT locationId FROM inventory_item WHERE itemId = ?`, [item.id])
            .map((row) => row.locationId)
        : []

    const tx = db.transaction(() => {
      this._upsertItem(item)

      // Only a combo retires its stock rows. Switching SINGLE <-> VARIATION
      // keeps both sets of rows; whichever set doesn't match the item's
      // inventoryMode is excluded from every inventory read and sale.
      if (willBeCombo) this._retireInventoryForItem(item.id, timestamp)

      const normalizedVariations = variations.map((variation) => {
        const normalizedVariation = {
          ...variation,
          itemId: item.id,
          price: Number(variation.price ?? 0),
          isActive: toDbBool(variation.isActive),
          version: variation.version ?? 1,
          deviceId: ctx.deviceId ?? variation.deviceId ?? null,
          deletedAt: variation.deletedAt ?? null,
          createdAt: variation.createdAt ?? timestamp,
          updatedAt: variation.updatedAt ?? timestamp
        }
        this._upsertVariation(normalizedVariation)
        return normalizedVariation
      })

      // A variation gets no stock row of its own just from being saved here
      // (see initStock — it's a separate, deliberate call). Without this, a
      // variation added via Item Edit has no inventory_item row at all, so a
      // sale against it silently records no movement (getStockForItem finds
      // nothing) instead of erroring or tracking stock. initStock is
      // idempotent, so this also self-heals any variation left over from
      // before this fix existed.
      if (trackedLocationIds.length > 0) {
        if (isVariationType) {
          for (const variation of normalizedVariations) {
            if (!variation.isActive || variation.deletedAt) continue
            for (const locationId of trackedLocationIds) {
              inventoryService.initStock({
                itemId: item.id,
                locationId,
                variationId: variation.id,
                quantity: 0,
                userId: ctx.userId ?? null,
                reviveRetired: true
              })
            }
          }
        } else {
          // Switched (back) to SINGLE: make sure the item-level counter exists,
          // reviving its old row (and quantity) when it was retired earlier.
          for (const locationId of trackedLocationIds) {
            inventoryService.initStock({
              itemId: item.id,
              locationId,
              quantity: 0,
              userId: ctx.userId ?? null,
              reviveRetired: true
            })
          }
        }
      }

      this._syncItemModifiers(item.id, modifiers, { timestamp, deviceId: ctx.deviceId ?? null })
      this._syncItemRecipes(item.id, recipes, { timestamp, deviceId: ctx.deviceId ?? null })

      const itemForSync2 = { ...item }
      delete itemForSync2.printerId
      addToOutbox('item', existing ? 'UPDATE' : 'CREATE', {
        ...itemForSync2,
        category: getCategory(item.categoryId),
        variations,
        modifiers,
        recipes
      })
    })

    tx()
    return this.getById(item.id)
  },

  update(input, ctx = {}) {
    const existing = this.getById(input.id)
    if (!existing || existing.archivedAt) throw new Error('Item not found')

    const updated = {
      ...existing,
      ...input,
      // price is NOT NULL in the schema — a blank price (allowed once an item
      // has variations) must be stored as 0, never null, or this throws a
      // constraint violation on save.
      price: 'price' in input ? (input.price != null ? Number(input.price) : 0) : existing.price,
      sku: 'sku' in input ? input.sku?.trim() || null : existing.sku,
      barcode: 'barcode' in input ? input.barcode?.trim() || null : existing.barcode,
      isActive: toDbBool(input.isActive, existing.isActive),
      trackInventory: toDbBool(input.trackInventory, existing.trackInventory),
      // update() never changes the type or variations — productType stays as
      // stored and inventoryMode follows from it, not from what the caller sent.
      productType: _resolveProductType(
        null,
        existing.productType,
        _hasActiveVariations(existing.variations)
      ),
      inventoryMode: _deriveInventoryMode(
        _resolveProductType(null, existing.productType, _hasActiveVariations(existing.variations))
      ),
      variablePrice: toDbBool(input.variablePrice, existing.variablePrice ?? 0),
      soldByWeight: toDbBool(input.soldByWeight, existing.soldByWeight ?? 0),
      // Empty = visible everywhere (the default).
      locationIds: Array.isArray(input.locationIds)
        ? input.locationIds
        : (existing.locationIds ?? []),
      version: nextVersion(existing.version),
      updatedAt: now(),
      deviceId: ctx.deviceId ?? existing.deviceId
    }

    // Only validate what actually changed — see the identical comment in
    // applyChange() for why this must not re-check untouched fields.
    assertSkuBarcodeUnique({
      sku: updated.sku !== (existing.sku ?? null) ? updated.sku : null,
      barcode: updated.barcode !== (existing.barcode ?? null) ? updated.barcode : null,
      excludeItemId: updated.id
    })

    // Variable price can't coexist with real per-variation pricing — this
    // path only touches plain item fields (variations change via
    // applyChange, which has the matching guard), so check against whatever
    // variations already exist.
    //
    // Only a flag the caller is explicitly turning on is a conflict. One merely
    // inherited from the stored row is stale data from before these guards
    // existed; throwing on it would block every later edit — including turning
    // the product off or deleting it — so it is cleared instead, and the
    // cleared value syncs up and repairs the backend row too.
    if (updated.productType === 'VARIATION') {
      if (!toDbBool(input.variablePrice, 0)) updated.variablePrice = 0
      if (!toDbBool(input.soldByWeight, 0)) updated.soldByWeight = 0
    }
    if (updated.variablePrice && updated.productType === 'VARIATION') {
      throw new Error('This item has variations and cannot have a variable price')
    }
    if (updated.soldByWeight && updated.productType === 'VARIATION') {
      throw new Error('This item has variations and cannot be sold by weight')
    }
    if (updated.variablePrice && updated.soldByWeight) {
      throw new Error('An item cannot be both variable price and sold by weight')
    }

    const costChanged = 'cost' in input && this._costChanged(existing.cost, input.cost)

    const tx = db.transaction(() => {
      this._upsertItem(updated)

      if (costChanged) {
        this._recordCostChange({
          itemId: updated.id,
          previousCost: existing.cost ?? null,
          cost: updated.cost ?? null
        })
      }

      const updatedForSync = { ...updated }
      delete updatedForSync.printerId
      addToOutbox('item', 'UPDATE', {
        ...updatedForSync,
        category: getCategory(updated.categoryId)
      })
    })

    tx()
    return updated
  },

  updateLocal(input, ctx = {}) {
    return this.update(input, ctx)
  },

  // Replaces (not merges) each item's locationIds with the same list — the
  // bulk-assign screen's "select N products, pick a location" action. Loops
  // update() (same shape as the backend's mirror of this method, and as
  // RestockPage's batchRestock) rather than a raw bulk SQL statement, so
  // each item still gets its normal validation/version/sync handling.
  bulkSetLocations({ itemIds, locationIds }, ctx = {}) {
    if (!Array.isArray(itemIds) || itemIds.length === 0) {
      throw new Error('itemIds is required')
    }
    const safeLocationIds = Array.isArray(locationIds) ? locationIds : []

    let count = 0
    for (const itemId of itemIds) {
      if (!this.getById(itemId)) continue
      this.update({ id: itemId, locationIds: safeLocationIds }, ctx)
      count++
    }
    return count
  }
}
