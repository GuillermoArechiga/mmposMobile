// COPY of mmPosApp/src/main/db/services/item/reading.js (npm run engine). Do not edit here.
import { db } from '../../../../../platform/database.js'
import { searchGlob } from '../../../../shared/searchText.js'
import { SOLD_AT_LOCATION } from './lookups.js'

/** Finding and listing products. */
export const itemReading = {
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
  },

  getAll({ activeOnly = false } = {}) {
    const items = db.all(`
      SELECT *
      FROM item
      WHERE deletedAt IS NULL
      ${activeOnly ? 'AND isActive = 1' : ''}
      ORDER BY createdAt DESC
    `)
    return items.map((item) => this.hydrateItem(item))
  },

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

    if (locationId) {
      clauses.push(SOLD_AT_LOCATION)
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
  },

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

    // This is what actually gates sellability at a given location (unlike
    // getPage, which is the catalog-management list and stays unfiltered by
    // default).
    if (locationId) {
      clauses.push(SOLD_AT_LOCATION)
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
  },

  // Item match wins over variation match: a retail product with no variations
  // carries its own sku/barcode; a restaurant/apparel item with size/flavor
  // variants keeps its codes on the variation. Scanning always resolves the
  // most specific sellable unit first.
  findByCode({ code, locationId = null, activeOnly = true } = {}) {
    const term = code?.trim()
    if (!term) return null

    const itemClauses = [
      'i.deletedAt IS NULL',
      '(i.sku = ? COLLATE NOCASE OR i.barcode = ? COLLATE NOCASE)',
      // A VARIATION product has no sellable base unit of its own.
      "COALESCE(i.productType, 'SINGLE') = 'SINGLE'"
    ]
    const itemParams = [term, term]
    if (activeOnly) itemClauses.push('i.isActive = 1')
    if (locationId) {
      itemClauses.push(SOLD_AT_LOCATION)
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
      clauses.push(SOLD_AT_LOCATION)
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
  },

  getById(id) {
    const item = db.get(`SELECT * FROM item WHERE id = ?`, [id])
    return item ? this.hydrateItem(item) : null
  },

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
}
