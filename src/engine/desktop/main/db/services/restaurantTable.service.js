// COPY of mmPosApp/src/main/db/services/restaurantTable.service.js (npm run engine). Do not edit here.
import { db } from '../../../../platform/database.js'
import { now, toDbBool, nextVersion, addToOutbox, newId } from './serviceUtils.js'

// The order the restaurant arranged (position 1, 2, 3...); tables not arranged yet come after, by name in natural
// order ("Mesa 2" before "Mesa 10"). Same rule as the renderer's table/ordering.js.
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })
const rankOf = (t) => (Number(t.position) > 0 ? Number(t.position) : Infinity)
export const compareTables = (a, b) =>
  rankOf(a) - rankOf(b) || collator.compare(String(a.name ?? ''), String(b.name ?? ''))

export class RestaurantTableService {
  // locationId is required — without it we must never silently return every
  // location's tables/areas (a device with a momentarily-unresolved location
  // must see nothing, not another restaurant's floor plan).
  getAreas({ locationId } = {}) {
    if (!locationId) return []

    // Return area names from the area table; fall back to uncategorized for tables without areaId
    const rows = db.all(
      `SELECT a.name
       FROM area a
       WHERE a.isActive = 1 AND a.deletedAt IS NULL AND a.locationId = ?
       ORDER BY a.position ASC, a.name ASC`,
      [locationId]
    )
    const names = rows.map((r) => r.name)

    const hasUncategorized = db.get(
      `SELECT 1 FROM restaurant_table
       WHERE areaId IS NULL AND deletedAt IS NULL AND locationId = ?
       LIMIT 1`,
      [locationId]
    )
    if (hasUncategorized) names.push('__uncategorized__')
    return names
  }

  async getAll({ locationId, activeOnly = false } = {}) {
    if (!locationId) return []

    const rows = db.all(
      `SELECT rt.*, a.name AS areaName
       FROM restaurant_table rt
       LEFT JOIN area a ON a.id = rt.areaId
       WHERE rt.deletedAt IS NULL
         AND rt.locationId = ?
         ${activeOnly ? 'AND rt.isActive = 1' : ''}
       ORDER BY rt.createdAt ASC`,
      [locationId]
    )
    return [...rows].sort(compareTables)
  }

  async getById(id) {
    return db.get(`SELECT * FROM restaurant_table WHERE id = ? LIMIT 1`, [id])
  }

  async applyChange(payload) {
    if (!payload?.id) throw new Error('Table ID required')
    return db.transaction(() => {
      this._upsertTable(payload)
    })()
  }

  _upsertTable(table) {
    db.run(
      `INSERT INTO restaurant_table (
        id, locationId, name, seats, isActive,
        area, areaId, position,
        version, deviceId, deletedAt, createdAt, updatedAt
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        locationId = excluded.locationId,
        name       = excluded.name,
        seats      = excluded.seats,
        isActive   = excluded.isActive,
        area       = excluded.area,
        areaId     = excluded.areaId,
        position   = excluded.position,
        version    = excluded.version,
        deviceId   = excluded.deviceId,
        deletedAt  = excluded.deletedAt,
        updatedAt  = excluded.updatedAt`,
      [
        table.id,
        table.locationId ?? null,
        table.name,
        table.seats ?? 1,
        toDbBool(table.isActive),
        table.area ?? null,
        table.areaId ?? null,
        table.position ?? null,
        table.version ?? 1,
        table.deviceId ?? null,
        table.deletedAt ?? null,
        table.createdAt,
        table.updatedAt
      ]
    )
  }

  _resolveAreaName(areaId) {
    if (!areaId) return null
    const a = db.get(`SELECT name FROM area WHERE id = ? LIMIT 1`, [areaId])
    return a?.name ?? null
  }

  async createLocal(input) {
    const name = input?.name?.trim()
    if (!name) throw new Error('Table name is required')
    if (!input?.locationId) throw new Error('locationId required')

    const duplicate = db.get(
      `SELECT id, version, deletedAt, createdAt
       FROM restaurant_table
       WHERE locationId = ? AND LOWER(name) = LOWER(?)
       LIMIT 1`,
      [input.locationId, name]
    )
    if (duplicate && !duplicate.deletedAt) {
      throw new Error('A table with this name already exists')
    }

    const id = input.id ?? newId()
    const ts = now()
    const areaName = input.areaId ? this._resolveAreaName(input.areaId) : (input.area ?? null)

    if (duplicate) {
      await db.run(
        `UPDATE restaurant_table
         SET name = ?,
             seats = ?,
             isActive = 1,
             area = ?,
             areaId = ?,
             position = ?,
             version = ?,
             deletedAt = NULL,
             updatedAt = ?
         WHERE id = ?`,
        [
          name,
          input.seats ?? 1,
          areaName,
          input.areaId ?? null,
          input.position ?? null,
          nextVersion(duplicate.version),
          ts,
          duplicate.id
        ]
      )

      const restored = await this.getById(duplicate.id)
      addToOutbox('restaurant_table', 'UPDATE', restored)
      return restored
    }

    await db.run(
      `INSERT INTO restaurant_table (
        id, locationId, name, seats, isActive,
        area, areaId, position, version, createdAt, updatedAt
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        input.locationId ?? null,
        name,
        input.seats ?? 1,
        1,
        areaName,
        input.areaId ?? null,
        input.position ?? null,
        1,
        ts,
        ts
      ]
    )

    const created = await this.getById(id)
    addToOutbox('restaurant_table', 'CREATE', created)
    return created
  }

  async updateLocal(input) {
    const existing = await this.getById(input.id)
    if (!existing) throw new Error('Table not found')

    const updatedAt = now()
    const version = input.version ?? nextVersion(existing.version)

    // Resolve area name from areaId when provided
    let areaValue = input.area
    if (input.areaId !== undefined) {
      areaValue = input.areaId ? this._resolveAreaName(input.areaId) : null
    }

    await db.run(
      `UPDATE restaurant_table
       SET
         name       = COALESCE(?, name),
         locationId = COALESCE(?, locationId),
         seats      = COALESCE(?, seats),
         area       = ?,
         areaId     = ?,
         position   = COALESCE(?, position),
         isActive   = COALESCE(?, isActive),
         version    = ?,
         updatedAt  = ?
       WHERE id = ?`,
      [
        input.name ?? null,
        input.locationId ?? null,
        input.seats ?? null,
        areaValue !== undefined ? areaValue : existing.area,
        input.areaId !== undefined ? input.areaId || null : existing.areaId,
        input.position ?? null,
        input.isActive !== undefined ? toDbBool(input.isActive) : null,
        version,
        updatedAt,
        input.id
      ]
    )

    const updated = await this.getById(input.id)
    addToOutbox('restaurant_table', 'UPDATE', updated)
    return updated
  }

  async toggleLocal({ id, enabled }) {
    const existing = await this.getById(id)
    if (!existing) throw new Error('Table not found')

    await db.run(
      `UPDATE restaurant_table SET isActive = ?, version = ?, updatedAt = ? WHERE id = ?`,
      [enabled ? 1 : 0, nextVersion(existing.version), now(), id]
    )

    const toggled = await this.getById(id)
    addToOutbox('restaurant_table', 'UPDATE', toggled)
    return toggled
  }

  getUpdatedSince(since) {
    return db.all(`SELECT * FROM restaurant_table WHERE updatedAt > ? ORDER BY updatedAt ASC`, [
      since
    ])
  }
}
