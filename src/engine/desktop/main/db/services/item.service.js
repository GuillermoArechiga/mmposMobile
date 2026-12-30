// COPY of mmPosApp/src/main/db/services/item.service.js (npm run engine). Do not edit here.
import { db } from '../../../../platform/database.js'
import {
  now,
  toDbBool,
  nextVersion,
  addToOutbox,
  newId,
  cancelPendingChildCreates
} from './serviceUtils.js'
import { InventoryService } from './inventory.service.js'
import { markPhotoChange, photoIdFrom } from './photo.service.js'
import { searchGlob } from '../../../shared/searchText.js'

const inventoryService = new InventoryService()

// productType is the user's explicit choice of how a product is sold:
//   SINGLE    — sold with its own price/stock; any variation rows it still has
//               are kept in the database but ignored everywhere.
//   VARIATION — sold only through its variations; its own price is unused.
// inventoryMode is derived from it (never accepted from a client payload), so
// the two can never disagree about which stock row a sale resolves to.
const PRODUCT_TYPES = ['SINGLE', 'VARIATION']

function _hasActiveVariations(variations) {
  return (variations || []).some((v) => v.isActive && !v.deletedAt)
}

// An explicit, valid type wins. Without one (a payload from a client or
// backend that predates the column) fall back to what the item already was,
// and for a brand-new item to what its variations imply.
function _resolveProductType(requested, existingType, hasActiveVariations) {
  if (PRODUCT_TYPES.includes(requested)) return requested
  if (PRODUCT_TYPES.includes(existingType)) return existingType
  return hasActiveVariations ? 'VARIATION' : 'SINGLE'
}

function _deriveInventoryMode(productType) {
  return productType === 'VARIATION' ? 'VARIATION' : 'ITEM'
}

function getCategory(categoryId) {
  if (!categoryId) return null
  return db.get(`SELECT * FROM category WHERE id = ?`, [categoryId]) ?? null
}

// sku/barcode identify a single sellable unit across the whole local catalog
// (one business per device), so they must be unique across BOTH item and
// item_variation — not just within one table — or barcode scans would be
// ambiguous. excludeItemId/excludeVariationId let an update skip its own row.
function findSkuBarcodeConflict(
  column,
  value,
  { excludeItemId = null, excludeVariationId = null } = {}
) {
  if (!value) return null

  const itemMatch = db.get(
    `SELECT id FROM item WHERE ${column} = ? COLLATE NOCASE AND deletedAt IS NULL AND id != ? LIMIT 1`,
    [value, excludeItemId ?? '']
  )
  if (itemMatch) return itemMatch

  return db.get(
    `SELECT id FROM item_variation WHERE ${column} = ? COLLATE NOCASE AND deletedAt IS NULL AND id != ?
       AND itemId NOT IN (SELECT id FROM item WHERE archivedAt IS NOT NULL) LIMIT 1`,
    [value, excludeVariationId ?? '']
  )
}

function assertSkuBarcodeUnique({
  sku,
  barcode,
  excludeItemId = null,
  excludeVariationId = null
} = {}) {
  const opts = { excludeItemId, excludeVariationId }
  if (sku && findSkuBarcodeConflict('sku', sku, opts)) {
    throw new Error('SKU already exists')
  }
  if (barcode && findSkuBarcodeConflict('barcode', barcode, opts)) {
    throw new Error('Barcode already exists')
  }
}

// The product's own codes, as a starting point for "no two of my rows share a
// code". A VARIATION product's own codes are inert — hidden in the form, never
// matched by a scan, and ignored by the server when it checks that product's
// variations — so they must not reject a variation that carries the same code.
function _ownCodes(productType, code) {
  return new Set(productType !== 'VARIATION' && code ? [code.toLowerCase()] : [])
}

export class ItemService {
  /**
   * The product already holding this name, SKU or barcode (turned off ones
   * included), so the form can offer to open it instead of only refusing.
   * Takes the same input as create(). Returns null when nothing matches.
   */
  findDuplicate({ name, sku, barcode, variations = [] } = {}) {
    const found = (row, field) => ({
      id: row.id,
      name: row.name,
      isActive: Boolean(row.isActive),
      field
    })

    const trimmedName = name?.trim()
    if (trimmedName) {
      const row = db.get(
        `SELECT id, name, isActive FROM item WHERE LOWER(name) = LOWER(?) AND archivedAt IS NULL
         ORDER BY isActive DESC LIMIT 1`,
        [trimmedName]
      )
      if (row) return found(row, 'name')
    }

    for (const column of ['sku', 'barcode']) {
      const values = [{ sku, barcode }, ...variations].map((v) => v[column]?.trim()).filter(Boolean)
      for (const value of values) {
        const row =
          db.get(
            `SELECT id, name, isActive FROM item WHERE ${column} = ? COLLATE NOCASE AND deletedAt IS NULL LIMIT 1`,
            [value]
          ) ??
          db.get(
            `SELECT i.id, i.name, i.isActive FROM item_variation v INNER JOIN item i ON i.id = v.itemId
             WHERE v.${column} = ? COLLATE NOCASE AND v.deletedAt IS NULL AND i.archivedAt IS NULL LIMIT 1`,
            [value]
          )
        if (row) return found(row, column)
      }
    }

    return null
  }

  getAll({ activeOnly = false } = {}) {
    const items = db.all(`
      SELECT *
      FROM item
      WHERE deletedAt IS NULL
      ${activeOnly ? 'AND isActive = 1' : ''}
      ORDER BY createdAt DESC
    `)
    return items.map((item) => this.hydrateItem(item))
  }

  getPage({
    search = '',
    categoryId = null,
    locationId = null,
    page = 1,
    pageSize = 100,
    activeOnly = false,
    // 'active' | 'off' | 'all' — the list's Active / Off tabs. An unknown value
    // behaves like 'all' so a stale caller can never hide products by accident.
    status = 'all'
  } = {}) {
    const term = search.trim()
    // Products turned off by an older backend also carry a deletedAt — they
    // still belong in the Off tab, so only hide deleted rows that are active.
    const clauses = ['(i.deletedAt IS NULL OR i.isActive = 0)', 'i.archivedAt IS NULL']
    const params = []

    if (activeOnly) {
      clauses.push('i.isActive = 1')
      clauses.push('i.deletedAt IS NULL')
    }

    if (categoryId) {
      clauses.push('i.categoryId = ?')
      params.push(categoryId)
    }

    // Empty locationIds ('[]', the default) means visible everywhere — only
    // a non-empty list narrows an item to specific locations.
    if (locationId) {
      clauses.push(`(
        json_array_length(i.locationIds) = 0
        OR EXISTS (SELECT 1 FROM json_each(i.locationIds) WHERE value = ?)
      )`)
      params.push(locationId)
    }

    if (term) {
      clauses.push(`(
        i.name GLOB ?
        OR c.name GLOB ?
        OR EXISTS (
          SELECT 1 FROM item_variation iv
          WHERE iv.itemId = i.id AND iv.deletedAt IS NULL
            AND COALESCE(i.productType, 'SINGLE') = 'VARIATION'
            AND (iv.sku LIKE ? COLLATE NOCASE OR iv.barcode LIKE ? COLLATE NOCASE OR iv.name GLOB ?)
        )
      )`)
      const like = `%${term}%`
      const plain = searchGlob(term)
      params.push(plain, plain, like, like, plain)
    }

    // Counts for both tabs use the same search/category/location filters but
    // ignore the status tab itself, so each tab can show how many it holds.
    const baseWhere = clauses.join(' AND ')
    const countsRow = db.get(
      `SELECT
         COALESCE(SUM(CASE WHEN i.isActive = 1 THEN 1 ELSE 0 END), 0) AS active,
         COALESCE(SUM(CASE WHEN i.isActive = 1 THEN 0 ELSE 1 END), 0) AS off
       FROM item i LEFT JOIN category c ON c.id = i.categoryId WHERE ${baseWhere}`,
      params
    )
    const counts = { active: Number(countsRow?.active ?? 0), off: Number(countsRow?.off ?? 0) }

    if (status === 'active') clauses.push('i.isActive = 1')
    else if (status === 'off') clauses.push('i.isActive = 0')

    const where = clauses.join(' AND ')

    const countRow = db.get(
      `SELECT COUNT(*) AS total FROM item i LEFT JOIN category c ON c.id = i.categoryId WHERE ${where}`,
      params
    )
    const total = Number(countRow?.total ?? 0)
    const totalPages = Math.max(1, Math.ceil(total / pageSize))
    const safePage = Math.min(Math.max(1, page), totalPages)
    const offset = (safePage - 1) * pageSize

    const rows = db.all(
      `SELECT i.* FROM item i
       LEFT JOIN category c ON c.id = i.categoryId
       WHERE ${where}
       ORDER BY i.name ASC
       LIMIT ? OFFSET ?`,
      [...params, pageSize, offset]
    )

    return {
      items: rows.map((item) => this.hydrateItem(item)),
      total,
      counts,
      page: safePage,
      pageSize,
      totalPages
    }
  }

  searchMenu({ categoryId, search = '', locationId = null, activeOnly = true, limit = 100 } = {}) {
    const term = search.trim()
    const clauses = ['i.deletedAt IS NULL']
    const params = []

    if (activeOnly) {
      clauses.push('i.isActive = 1')
    }

    if (categoryId && !term) {
      clauses.push('i.categoryId = ?')
      params.push(categoryId)
    }

    // Empty locationIds ('[]', the default) means visible everywhere — only
    // a non-empty list narrows an item to specific locations. This is what
    // actually gates sellability at a given location (unlike getPage, which
    // is the catalog-management list and stays unfiltered by default).
    if (locationId) {
      clauses.push(`(
        json_array_length(i.locationIds) = 0
        OR EXISTS (SELECT 1 FROM json_each(i.locationIds) WHERE value = ?)
      )`)
      params.push(locationId)
    }

    if (term) {
      clauses.push(`
        (
          i.name GLOB ?
          OR i.sku LIKE ? COLLATE NOCASE
          OR i.barcode LIKE ? COLLATE NOCASE
          OR c.name GLOB ?
          OR EXISTS (
            SELECT 1
            FROM item_variation iv
            WHERE iv.itemId = i.id
              AND iv.deletedAt IS NULL
              AND COALESCE(i.productType, 'SINGLE') = 'VARIATION'
              AND (
                iv.name GLOB ?
                OR iv.sku LIKE ? COLLATE NOCASE
                OR iv.barcode LIKE ? COLLATE NOCASE
              )
          )
        )
      `)
      const like = `%${term}%`
      const plain = searchGlob(term)
      params.push(plain, like, like, plain, plain, like, like)
    }

    const items = db.all(
      `
      SELECT i.*, c.name AS categoryName
      FROM item i
      LEFT JOIN category c ON c.id = i.categoryId
      WHERE ${clauses.join(' AND ')}
      ORDER BY i.name ASC
      LIMIT ?
    `,
      [...params, Number(limit)]
    )

    return items.map((item) => this.hydrateItem(item))
  }

  // Item match wins over variation match: a retail product with no variations
  // carries its own sku/barcode; a restaurant/apparel item with size/flavor
  // variants keeps its codes on the variation. Scanning always resolves the
  // most specific sellable unit first.
  findByCode({ code, locationId = null, activeOnly = true } = {}) {
    const term = code?.trim()
    if (!term) return null

    // Empty locationIds ('[]', the default) means visible everywhere — only
    // a non-empty list narrows an item to specific locations.
    const locationClause = `(
      json_array_length(i.locationIds) = 0
      OR EXISTS (SELECT 1 FROM json_each(i.locationIds) WHERE value = ?)
    )`

    const itemClauses = [
      'i.deletedAt IS NULL',
      '(i.sku = ? COLLATE NOCASE OR i.barcode = ? COLLATE NOCASE)',
      // A VARIATION product has no sellable base unit of its own.
      "COALESCE(i.productType, 'SINGLE') = 'SINGLE'"
    ]
    const itemParams = [term, term]
    if (activeOnly) itemClauses.push('i.isActive = 1')
    if (locationId) {
      itemClauses.push(locationClause)
      itemParams.push(locationId)
    }

    const itemMatch = db.get(
      `SELECT id FROM item i WHERE ${itemClauses.join(' AND ')} ORDER BY i.updatedAt DESC LIMIT 1`,
      itemParams
    )

    if (itemMatch) {
      const item = this.getById(itemMatch.id)
      return item ? { item, variation: null } : null
    }

    const clauses = [
      'iv.deletedAt IS NULL',
      '(iv.sku = ? COLLATE NOCASE OR iv.barcode = ? COLLATE NOCASE)',
      // Variations of a SINGLE product are kept but not sellable.
      "COALESCE(i.productType, 'SINGLE') = 'VARIATION'",
      'i.archivedAt IS NULL'
    ]
    const params = [term, term]

    if (activeOnly) {
      clauses.push('iv.isActive = 1')
      clauses.push('i.isActive = 1')
      clauses.push('i.deletedAt IS NULL')
    }
    if (locationId) {
      clauses.push(locationClause)
      params.push(locationId)
    }

    const variation = db.get(
      `
      SELECT iv.*
      FROM item_variation iv
      INNER JOIN item i ON i.id = iv.itemId
      WHERE ${clauses.join(' AND ')}
      ORDER BY iv.updatedAt DESC
      LIMIT 1
    `,
      params
    )

    if (!variation) return null

    const item = this.getById(variation.itemId)
    const hydratedVariation = item?.variations?.find((v) => v.id === variation.id) ?? variation

    return item ? { item, variation: hydratedVariation } : null
  }

  getById(id) {
    const item = db.get(`SELECT * FROM item WHERE id = ?`, [id])
    return item ? this.hydrateItem(item) : null
  }

  hydrateItem(item) {
    const variations = db.all(
      `SELECT * FROM item_variation WHERE itemId = ? AND deletedAt IS NULL ORDER BY name ASC`,
      [item.id]
    )

    const modifierRows = db.all(
      `
      SELECT
        im.id, im.itemId, im.modifierId,
        im.isActive, im.min, im.max,
        im.version, im.deviceId, im.deletedAt,
        im.createdAt, im.updatedAt,
        m.id AS m_id, m.name AS m_name,
        m.price AS m_price, m.isActive AS m_isActive,
        m.photoId AS m_photoId, m.version AS m_version, m.updatedAt AS m_updatedAt
      FROM item_modifier im
      INNER JOIN modifier m ON m.id = im.modifierId
      WHERE im.itemId = ?
        AND im.deletedAt IS NULL AND im.isActive = 1
        AND m.deletedAt IS NULL AND m.isActive = 1
      ORDER BY m.name ASC
      `,
      [item.id]
    )

    const modifiers = modifierRows.map((r) => ({
      id: r.id,
      itemId: r.itemId,
      modifierId: r.modifierId,
      isActive: Boolean(r.isActive),
      min: r.min,
      max: r.max,
      version: r.version,
      deviceId: r.deviceId,
      deletedAt: r.deletedAt,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
      modifier: {
        id: r.m_id,
        name: r.m_name,
        price: r.m_price,
        isActive: Boolean(r.m_isActive),
        photoId: r.m_photoId ?? null,
        // Without them, saving any product would send this extra as a first version, which the server ignores.
        version: r.m_version,
        updatedAt: r.m_updatedAt
      }
    }))

    const recipes = db.all(
      `
      SELECT
        ir.id, ir.itemId, ir.ingredientId, ir.ingredientVariationId,
        ir.quantity, ir.version, ir.deviceId, ir.deletedAt,
        ir.createdAt, ir.updatedAt,
        i.name AS ingredientName,
        iv.name AS ingredientVariationName
      FROM item_recipe ir
      INNER JOIN item i ON i.id = ir.ingredientId
      LEFT JOIN item_variation iv ON iv.id = ir.ingredientVariationId
      WHERE ir.itemId = ? AND ir.deletedAt IS NULL
      ORDER BY i.name ASC
      `,
      [item.id]
    )

    // locationIds is stored as JSON text (SQLite has no array type) — every
    // caller of hydrateItem should only ever see a real array.
    let locationIds = []
    try {
      const parsed = JSON.parse(item.locationIds || '[]')
      if (Array.isArray(parsed)) locationIds = parsed
    } catch {
      /* malformed JSON in an old row — treat as unrestricted */
    }

    return { ...item, locationIds, variations, modifiers, recipes }
  }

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
  }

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
  }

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
  }

  updateLocal(input, ctx = {}) {
    return this.update(input, ctx)
  }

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
  }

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
  }

  // ─── Turning a product back on ──────────────────────────────────────────
  // While a product is off, a new one can be created that looks just like it.
  // Turning the old one on again must not leave two active products sharing a
  // name, SKU or barcode, so the user changes those first.

  /**
   * What stops this product from being turned on, with the values in `changes`
   * applied: { name, sku, barcode, variations: { [variationId]: { sku, barcode } } }.
   * Returns [] when nothing does.
   */
  findActivationConflicts({ id, changes = {} } = {}) {
    const existing = this.getById(id)
    if (!existing || existing.archivedAt) throw new Error('Item not found')
    return this._activationConflicts(existing, this._applyCodeChanges(existing, changes))
  }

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
  }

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
  }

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
  }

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
  }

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
  }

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
  }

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
  }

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
  }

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
  }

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
  }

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
  }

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

  // ─── Recipes (combo items — sale deducts ingredient stock, not their own) ──

  // An ingredient can't itself be a combo (have its own recipe), and a combo
  // can't also be used as someone else's ingredient — together these rule out
  // any cycle, so deduction/reversal never needs to recurse (see
  // inventory.service.js's recordOrderSale/reverseOrderSale).
  _assertValidRecipes(itemId, recipes = []) {
    const hasActiveRecipe = recipes.some((r) => r.ingredientId && !r.deletedAt)

    if (hasActiveRecipe) {
      const usedAsIngredient = db.get(
        `SELECT 1 FROM item_recipe WHERE ingredientId = ? AND deletedAt IS NULL LIMIT 1`,
        [itemId]
      )
      if (usedAsIngredient) {
        throw new Error(
          'This item is used as an ingredient elsewhere and cannot also have its own recipe'
        )
      }
    }

    for (const r of recipes) {
      if (!r.ingredientId || r.deletedAt) continue

      if (r.ingredientId === itemId) {
        throw new Error('An item cannot be its own recipe ingredient')
      }

      const ingredientHasRecipe = db.get(
        `SELECT 1 FROM item_recipe WHERE itemId = ? AND deletedAt IS NULL LIMIT 1`,
        [r.ingredientId]
      )
      if (ingredientHasRecipe) {
        throw new Error('A recipe ingredient cannot itself be a combo item')
      }
    }
  }

  _syncItemRecipes(itemId, recipes = [], { timestamp, deviceId } = {}) {
    const activeKeys = new Set()

    for (const recipe of recipes) {
      if (!recipe.ingredientId) continue

      const relation = {
        id: recipe.id ?? newId(),
        itemId,
        ingredientId: recipe.ingredientId,
        ingredientVariationId: recipe.ingredientVariationId ?? null,
        quantity: Number(recipe.quantity ?? 0),
        version: recipe.version ?? 1,
        deviceId: deviceId ?? recipe.deviceId ?? null,
        deletedAt: recipe.deletedAt ?? null,
        createdAt: recipe.createdAt ?? timestamp ?? now(),
        updatedAt: recipe.updatedAt ?? timestamp ?? now()
      }

      this._upsertItemRecipe(relation)
      if (!relation.deletedAt) {
        activeKeys.add(relation.id)
        activeKeys.add(`${itemId}:${relation.ingredientId}:${relation.ingredientVariationId ?? ''}`)
      }
    }

    const existing = db.all(
      `SELECT id, ingredientId, ingredientVariationId FROM item_recipe WHERE itemId = ? AND deletedAt IS NULL`,
      [itemId]
    )

    for (const rel of existing) {
      const key = `${itemId}:${rel.ingredientId}:${rel.ingredientVariationId ?? ''}`
      if (activeKeys.has(rel.id) || activeKeys.has(key)) continue
      db.run(`UPDATE item_recipe SET deletedAt=?, updatedAt=?, version=version+1 WHERE id=?`, [
        timestamp ?? now(),
        timestamp ?? now(),
        rel.id
      ])
    }
  }

  _upsertItemRecipe(r) {
    const existing = db.get(
      `SELECT id FROM item_recipe WHERE itemId = ? AND ingredientId = ? AND ingredientVariationId IS ? LIMIT 1`,
      [r.itemId, r.ingredientId, r.ingredientVariationId]
    )
    const id = existing?.id ?? r.id

    db.run(
      `
      INSERT INTO item_recipe (
        id, itemId, ingredientId, ingredientVariationId, quantity,
        version, deviceId, deletedAt, createdAt, updatedAt
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        ingredientId = excluded.ingredientId,
        ingredientVariationId = excluded.ingredientVariationId,
        quantity = excluded.quantity,
        version = excluded.version,
        deviceId = excluded.deviceId,
        deletedAt = excluded.deletedAt,
        updatedAt = excluded.updatedAt
      `,
      [
        id,
        r.itemId,
        r.ingredientId,
        r.ingredientVariationId,
        r.quantity,
        Number(r.version),
        r.deviceId,
        r.deletedAt,
        r.createdAt,
        r.updatedAt
      ]
    )
  }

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

  // ─── Cost history (local mirror of backend ItemCostHistory) ─────────────────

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
  }

  _costChanged(previousCost, nextCost) {
    const prev = previousCost === null || previousCost === undefined ? null : Number(previousCost)
    const next = nextCost === null || nextCost === undefined ? null : Number(nextCost)
    return prev !== next
  }

  getCostHistory(itemId) {
    if (!itemId) throw new Error('Item ID required')
    return db.all(
      `SELECT * FROM item_cost_history
       WHERE itemId = ? AND deletedAt IS NULL
       ORDER BY datetime(createdAt) DESC`,
      [itemId]
    )
  }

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
