// COPY of mmPosApp/src/main/db/services/item/parts.js (npm run engine). Do not edit here.
import { db } from '../../../../../platform/database.js'
import { now, toDbBool, newId } from '../serviceUtils.js'
import { markPhotoChange, photoIdFrom } from '../photo.service.js'

/** The rows of a product: itself, its variations, its extras and its photos. */
export const itemParts = {
  _upsertItem(item) {
    const { photoId, version } = this._changePhoto('item', item.id, item)

    db.run(
      `
      INSERT INTO item (
        id, categoryId,
        name, price, cost, taxRate,
        sku, barcode,
        isActive, trackInventory, inventoryMode, productType, variablePrice, soldByWeight,
        locationIds,
        printerId,
        version, deviceId, deletedAt,
        createdAt, updatedAt,
        archivedAt, photoId
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        categoryId     = excluded.categoryId,
        name           = excluded.name,
        price          = excluded.price,
        cost           = excluded.cost,
        taxRate        = excluded.taxRate,
        sku            = excluded.sku,
        barcode        = excluded.barcode,
        isActive       = excluded.isActive,
        trackInventory = excluded.trackInventory,
        inventoryMode  = excluded.inventoryMode,
        productType    = excluded.productType,
        variablePrice  = excluded.variablePrice,
        soldByWeight   = excluded.soldByWeight,
        locationIds    = excluded.locationIds,
        printerId      = excluded.printerId,
        version        = excluded.version,
        deviceId       = excluded.deviceId,
        deletedAt      = excluded.deletedAt,
        updatedAt      = excluded.updatedAt,
        archivedAt     = excluded.archivedAt,
        photoId        = excluded.photoId
    `,
      [
        item.id,
        item.categoryId,
        item.name,
        item.price,
        item.cost,
        item.taxRate,
        item.sku ?? null,
        item.barcode ?? null,
        toDbBool(item.isActive),
        toDbBool(item.trackInventory, 0),
        item.inventoryMode ?? 'ITEM',
        item.productType ?? null,
        toDbBool(item.variablePrice, 0),
        toDbBool(item.soldByWeight, 0),
        JSON.stringify(Array.isArray(item.locationIds) ? item.locationIds : []),
        item.printerId ?? null,
        version,
        item.deviceId,
        item.deletedAt,
        item.createdAt,
        item.updatedAt,
        item.archivedAt ?? null,
        photoId
      ]
    )
  },

  /**
   * The photo to store for a record being saved, remembering that it has to be sent when it changes here, and the
   * version to store: a new photo always makes a new version, or the server would ignore it.
   */
  _changePhoto(table, id, input) {
    const stored = db.get(`SELECT photoId, version FROM ${table} WHERE id = ? LIMIT 1`, [id])
    const photoId = photoIdFrom(input, stored?.photoId)
    const version = Number(input.version ?? 1)
    if (photoId === (stored?.photoId ?? null)) return { photoId, version }
    markPhotoChange(table, id, photoId)
    return { photoId, version: Math.max(version, Number(stored?.version ?? 0) + 1) }
  },

  _upsertVariation(v) {
    // Resolve id by (itemId, name) so we always update the existing row
    // rather than trying to insert a duplicate that violates UNIQUE(itemId, name)
    const existing = db.get(
      `SELECT id, cost FROM item_variation WHERE itemId = ? AND name = ? LIMIT 1`,
      [v.itemId, v.name]
    )
    const id = existing?.id ?? v.id
    const { photoId, version } = this._changePhoto('item_variation', id, v)

    db.run(
      `
      INSERT INTO item_variation (
        id, itemId, name, price, cost, isActive,
        barcode, sku,
        version, deviceId, deletedAt,
        createdAt, updatedAt, photoId
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        price = excluded.price,
        cost = excluded.cost,
        isActive = excluded.isActive,
        barcode = excluded.barcode,
        sku = excluded.sku,
        version = excluded.version,
        deviceId = excluded.deviceId,
        deletedAt = excluded.deletedAt,
        updatedAt = excluded.updatedAt,
        photoId = excluded.photoId
    `,
      [
        id,
        v.itemId,
        v.name,
        v.price,
        v.cost ?? null,
        toDbBool(v.isActive),
        v.barcode,
        v.sku,
        version,
        v.deviceId,
        v.deletedAt,
        v.createdAt,
        v.updatedAt,
        photoId
      ]
    )

    if ('cost' in v && this._costChanged(existing?.cost ?? null, v.cost ?? null)) {
      this._recordCostChange({
        itemId: v.itemId,
        variationId: id,
        previousCost: existing?.cost ?? null,
        cost: v.cost ?? null
      })
    }
  },

  _upsertModifier(modifier) {
    const id = modifier.id
    // An extra is shared: the product being saved may carry an older copy than the one another product brought.
    const stored = db.get(`SELECT version, updatedAt FROM modifier WHERE id = ? LIMIT 1`, [id])
    const isOlder =
      Number(modifier.version ?? 1) < Number(stored?.version ?? 0) &&
      Date.parse(modifier.updatedAt) <= Date.parse(stored?.updatedAt)
    if (isOlder) return id
    const { photoId, version } = this._changePhoto('modifier', id, modifier)

    db.run(
      `
      INSERT INTO modifier (
        id, name, price, isActive,
        version, deviceId, deletedAt,
        createdAt, updatedAt, photoId
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        price = excluded.price,
        isActive = excluded.isActive,
        version = excluded.version,
        deviceId = excluded.deviceId,
        deletedAt = excluded.deletedAt,
        updatedAt = excluded.updatedAt,
        photoId = excluded.photoId
    `,
      [
        id,
        modifier.name,
        modifier.price,
        toDbBool(modifier.isActive),
        Math.max(version, Number(stored?.version ?? 0)),
        modifier.deviceId ?? null,
        modifier.deletedAt ?? null,
        modifier.createdAt,
        modifier.updatedAt,
        photoId
      ]
    )

    return id
  },

  _syncItemModifiers(itemId, modifiers = [], { timestamp, deviceId } = {}) {
    const activeKeys = new Set()

    for (const modifier of modifiers) {
      const rawModifierId = modifier.modifierId ?? modifier.modifier?.id
      if (!rawModifierId) continue

      let resolvedModifierId = rawModifierId
      if (modifier.modifier) {
        resolvedModifierId = this._upsertModifier({
          id: rawModifierId,
          name: modifier.modifier.name,
          price: Number(modifier.modifier.price ?? 0),
          isActive: modifier.modifier.isActive ?? 1,
          photoId: modifier.modifier.photoId,
          version: modifier.modifier.version ?? 1,
          deviceId: deviceId ?? modifier.modifier.deviceId ?? null,
          deletedAt: modifier.modifier.deletedAt ?? null,
          createdAt: modifier.modifier.createdAt ?? timestamp ?? now(),
          updatedAt: modifier.modifier.updatedAt ?? timestamp ?? now()
        })
      }

      const relation = {
        id: modifier.id ?? newId(),
        itemId,
        modifierId: resolvedModifierId,
        isActive: toDbBool(modifier.isActive),
        min: modifier.min ?? null,
        max: modifier.max ?? null,
        version: modifier.version ?? 1,
        deviceId: deviceId ?? modifier.deviceId ?? null,
        deletedAt: modifier.deletedAt ?? null,
        createdAt: modifier.createdAt ?? timestamp ?? now(),
        updatedAt: modifier.updatedAt ?? timestamp ?? now()
      }

      this._upsertItemModifier(relation)
      activeKeys.add(relation.id)
      activeKeys.add(`${itemId}:${resolvedModifierId}`)
    }

    const existing = db.all(
      `SELECT id, modifierId FROM item_modifier WHERE itemId = ? AND deletedAt IS NULL`,
      [itemId]
    )

    for (const rel of existing) {
      if (activeKeys.has(rel.id) || activeKeys.has(`${itemId}:${rel.modifierId}`)) continue
      db.run(
        `UPDATE item_modifier SET isActive=0, deletedAt=?, updatedAt=?, version=version+1 WHERE id=?`,
        [timestamp ?? now(), timestamp ?? now(), rel.id]
      )
    }
  },

  listModifiers() {
    const rows = db.all(
      `SELECT id, name, price, isActive, photoId, version, createdAt, updatedAt
       FROM modifier
       WHERE deletedAt IS NULL AND isActive = 1
       ORDER BY name ASC`
    )
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      price: r.price,
      isActive: Boolean(r.isActive),
      photoId: r.photoId ?? null,
      version: r.version,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt
    }))
  },

  _upsertItemModifier(m) {
    const existing = db.get(
      `SELECT id FROM item_modifier WHERE itemId = ? AND modifierId = ? LIMIT 1`,
      [m.itemId, m.modifierId]
    )
    const id = existing?.id ?? m.id

    db.run(
      `
      INSERT INTO item_modifier (id, itemId, modifierId, isActive, min, max, version, deviceId, deletedAt, createdAt, updatedAt)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        isActive=excluded.isActive, min=excluded.min, max=excluded.max,
        version=excluded.version, deviceId=excluded.deviceId,
        deletedAt=excluded.deletedAt, updatedAt=excluded.updatedAt
      `,
      [
        id,
        m.itemId,
        m.modifierId,
        toDbBool(m.isActive),
        m.min,
        m.max,
        Number(m.version),
        m.deviceId,
        m.deletedAt,
        m.createdAt,
        m.updatedAt
      ]
    )
  }
}
