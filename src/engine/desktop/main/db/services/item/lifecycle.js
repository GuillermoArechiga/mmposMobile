// COPY of mmPosApp/src/main/db/services/item/lifecycle.js (npm run engine). Do not edit here.
import { db } from '../../../../../platform/database.js'
import { now, nextVersion, addToOutbox, cancelPendingChildCreates } from '../serviceUtils.js'
import { _hasActiveVariations, _resolveProductType } from './productType.js'
import { getCategory } from './lookups.js'

/** Deleting, archiving and bringing products back. */
export const itemLifecycle = {
  delete(id, ctx = {}) {
    const existing = this.getById(id)
    if (!existing) throw new Error('Item not found')

    const updated = {
      ...existing,
      deletedAt: now(),
      isActive: 0,
      version: nextVersion(existing.version),
      updatedAt: now(),
      deviceId: ctx.deviceId ?? existing.deviceId
    }

    const tx = db.transaction(() => {
      this._upsertItem(updated)
      const neverSynced = addToOutbox('item', 'DELETE', {
        ...updated,
        category: getCategory(updated.categoryId)
      })

      // The item's own CREATE was cancelled outright — it never reached the
      // backend, so any inventory/cost-history CREATE queued separately for
      // it (not nested in the item's own payload) would upload referencing
      // an itemId the server has never seen and fail forever.
      if (neverSynced) {
        cancelPendingChildCreates(
          ['inventory_item', 'inventory_movement', 'item_cost_history'],
          'itemId',
          id
        )
      }
    })

    tx()
    return true
  },

  /**
   * What stops this product from being turned on, with the values in `changes`
   * applied: { name, sku, barcode, variations: { [variationId]: { sku, barcode } } }.
   * Returns [] when nothing does.
   *
   * While a product is off, a new one can be created that looks just like it. Turning the old one on again must not
   * leave two active products sharing a name, SKU or barcode, so the user changes those first.
   */
  findActivationConflicts({ id, changes = {} } = {}) {
    const existing = this.getById(id)
    if (!existing || existing.archivedAt) throw new Error('Item not found')
    return this._activationConflicts(existing, this._applyCodeChanges(existing, changes))
  },

  /** Applies the edits and turns the product on, or throws and changes nothing. */
  activate({ id, changes = {} } = {}, ctx = {}) {
    const existing = this.getById(id)
    if (!existing || existing.archivedAt) throw new Error('Item not found')

    const next = this._applyCodeChanges(existing, changes)
    if (!next.name) throw new Error('Item name is required')
    if (this._activationConflicts(existing, next).length) {
      throw new Error('Change the repeated name, SKU or barcode before turning this product on')
    }

    const timestamp = now()
    const updated = {
      ...next,
      isActive: 1,
      deletedAt: null,
      version: nextVersion(existing.version),
      updatedAt: timestamp,
      deviceId: ctx.deviceId ?? existing.deviceId
    }
    updated.variations = next.variations.map((v, i) =>
      v === existing.variations[i]
        ? v
        : { ...v, version: nextVersion(v.version), updatedAt: timestamp }
    )

    db.transaction(() => {
      this._upsertItem(updated)
      updated.variations.forEach((v, i) => {
        if (v !== existing.variations[i]) this._upsertVariation(v)
      })
      const forSync = { ...updated }
      delete forSync.printerId
      addToOutbox('item', 'UPDATE', { ...forSync, category: getCategory(updated.categoryId) })
    })()
    return updated
  },

  /**
   * "Delete permanently". For the user the product is gone everywhere and its
   * name, SKU and barcodes are free again. The row stays, with its name,
   * because past sales and reports point at it.
   */
  archive(id, ctx = {}) {
    const existing = this.getById(id)
    if (!existing) throw new Error('Item not found')

    const combo = db.get(
      `SELECT ir.id FROM item_recipe ir INNER JOIN item i ON i.id = ir.itemId
       WHERE ir.ingredientId = ? AND ir.deletedAt IS NULL AND i.archivedAt IS NULL LIMIT 1`,
      [id]
    )
    if (combo) {
      throw new Error('This product is used in a combo. Remove it from the combo first')
    }

    const timestamp = now()
    const updated = {
      ...existing,
      isActive: 0,
      // deletedAt keeps it out of everything that predates archivedAt.
      deletedAt: existing.deletedAt ?? timestamp,
      archivedAt: existing.archivedAt ?? timestamp,
      version: nextVersion(existing.version),
      updatedAt: timestamp,
      deviceId: ctx.deviceId ?? existing.deviceId
    }

    db.transaction(() => {
      this._upsertItem(updated)
      const forSync = { ...updated }
      delete forSync.printerId
      addToOutbox('item', 'UPDATE', { ...forSync, category: getCategory(updated.categoryId) })
    })()
    return true
  },

  // Untouched variations keep their identity, so callers can tell which changed.
  _applyCodeChanges(existing, changes) {
    const code = (source, key, current) =>
      key in source ? source[key]?.trim() || null : (current ?? null)
    return {
      ...existing,
      name: 'name' in changes ? (changes.name?.trim() ?? '') : existing.name,
      sku: code(changes, 'sku', existing.sku),
      barcode: code(changes, 'barcode', existing.barcode),
      variations: existing.variations.map((v) => {
        const edit = changes.variations?.[v.id]
        if (!edit) return v
        const sku = code(edit, 'sku', v.sku)
        const barcode = code(edit, 'barcode', v.barcode)
        return sku === (v.sku ?? null) && barcode === (v.barcode ?? null)
          ? v
          : { ...v, sku, barcode }
      })
    }
  },

  // A value left as it was only has to be free among products that are on. A
  // new value has to pass what saving a product already requires, which also
  // counts products that are off.
  _activationConflicts(existing, next) {
    const conflicts = []
    const add = (field, value, other, row = null) =>
      conflicts.push({
        field,
        value,
        variationId: row?.id ?? null,
        variationName: row?.name ?? null,
        otherName: other?.name ?? next.name,
        otherActive: Boolean(other?.isActive ?? true)
      })

    const sameName = next.name === existing.name
    const namesake = db.get(
      `SELECT name, isActive FROM item WHERE LOWER(name) = LOWER(?) AND id != ? AND archivedAt IS NULL
       ${sameName ? 'AND isActive = 1 AND deletedAt IS NULL' : ''} LIMIT 1`,
      [next.name, next.id]
    )
    if (namesake) add('name', next.name, namesake)

    const type = _resolveProductType(null, next.productType, _hasActiveVariations(next.variations))
    const rows =
      type === 'VARIATION' ? next.variations.filter((v) => v.isActive && !v.deletedAt) : [null]

    for (const field of ['sku', 'barcode']) {
      const seen = new Set()
      for (const variation of rows) {
        const value = (variation ?? next)[field]
        if (!value) continue
        const before = variation ? existing.variations.find((v) => v.id === variation.id) : existing
        const holder = this._codeHolder(field, value, next.id, value === before?.[field])
        // Two of this product's own variations given the same new code.
        const repeated = seen.has(value.toLowerCase()) && value !== before?.[field]
        seen.add(value.toLowerCase())
        if (holder || repeated) add(field, value, holder, variation)
      }
    }
    return conflicts
  },

  /** The other product holding a code: its name and whether it is on. */
  _codeHolder(column, value, itemId, activeOnly) {
    const item = db.get(
      `SELECT name, isActive FROM item
       WHERE ${column} = ? COLLATE NOCASE AND id != ? AND deletedAt IS NULL AND archivedAt IS NULL
       ${activeOnly ? "AND isActive = 1 AND COALESCE(productType, 'SINGLE') = 'SINGLE'" : ''} LIMIT 1`,
      [value, itemId]
    )
    if (item) return item
    return db.get(
      `SELECT i.name, i.isActive FROM item_variation v INNER JOIN item i ON i.id = v.itemId
       WHERE v.${column} = ? COLLATE NOCASE AND v.deletedAt IS NULL AND v.itemId != ? AND i.archivedAt IS NULL
       ${activeOnly ? "AND v.isActive = 1 AND i.isActive = 1 AND i.deletedAt IS NULL AND COALESCE(i.productType, 'VARIATION') = 'VARIATION'" : ''} LIMIT 1`,
      [value, itemId]
    )
  },

  // Soft-deletes any stock rows this item already had (from before it became
  // a combo) so it stops showing up as a trackable item anywhere — mirrors
  // mmPosBackend's ItemService.createRecipe.
  _retireInventoryForItem(itemId, timestamp) {
    const rows = db.all(`SELECT id FROM inventory_item WHERE itemId = ? AND deletedAt IS NULL`, [
      itemId
    ])
    if (rows.length === 0) return

    db.run(
      `UPDATE inventory_item SET deletedAt = ?, updatedAt = ?, version = version + 1 WHERE itemId = ? AND deletedAt IS NULL`,
      [timestamp, timestamp, itemId]
    )

    for (const row of rows) {
      const updated = db.get(`SELECT * FROM inventory_item WHERE id = ?`, [row.id])
      if (updated) addToOutbox('inventory_item', 'UPDATE', updated)
    }
  }
}
