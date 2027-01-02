// COPY of mmPosApp/src/main/db/services/area.service.js (npm run engine). Do not edit here.
import { db } from '../../../../platform/database.js'
import { now, toDbBool, nextVersion, addToOutbox, newId } from './serviceUtils.js'
import { rowWriter } from './rowWriter.js'

/** Largest floor plan accepted (JSON characters): hundreds of elements fit easily; this only stops garbage. */
export const MAX_LAYOUT_LENGTH = 200_000

/** A floor plan as stored: JSON text of an object with an `elements` array, or null to clear it. */
export function checkLayout(layout) {
  if (layout === null) return null
  if (typeof layout !== 'string') throw new Error('Floor plan must be JSON text')
  if (layout.length > MAX_LAYOUT_LENGTH) throw new Error('Floor plan is too large')
  let parsed
  try {
    parsed = JSON.parse(layout)
  } catch {
    throw new Error('Floor plan is not valid JSON')
  }
  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.elements)) {
    throw new Error('Floor plan has no elements')
  }
  return layout
}

// The floor plan is only replaced when one comes with the area.
const areaRows = rowWriter(
  'area',
  (area) => ({
    id: area.id,
    locationId: area.locationId,
    name: area.name,
    position: area.position ?? 0,
    isActive: toDbBool(area.isActive ?? 1),
    layout: area.layout ?? null,
    version: area.version ?? 1,
    deviceId: area.deviceId ?? null,
    deletedAt: area.deletedAt ?? null,
    createdAt: area.createdAt,
    updatedAt: area.updatedAt
  }),
  { merge: { layout: 'COALESCE(excluded.layout, area.layout)' } }
)

export class AreaService {
  // locationId is required — without it we must never silently return every
  // location's areas (a device with a momentarily-unresolved location must
  // see nothing, not another restaurant's areas).
  getAll({ locationId, activeOnly = false } = {}) {
    if (!locationId) return []

    return db.all(
      `SELECT * FROM area
       WHERE deletedAt IS NULL
         AND locationId = ?
         ${activeOnly ? 'AND isActive = 1' : ''}
       ORDER BY position ASC, name ASC`,
      [locationId]
    )
  }

  getById(id) {
    return db.get(`SELECT * FROM area WHERE id = ? LIMIT 1`, [id])
  }

  upsert(area) {
    return areaRows.save(area)
  }

  bulkUpsert(list = []) {
    areaRows.saveAll(list)
  }

  createLocal(input) {
    const name = input?.name?.trim()
    if (!name) throw new Error('Area name is required')
    if (!input?.locationId) throw new Error('locationId required')

    const duplicate = db.get(
      `SELECT id, version, deletedAt, createdAt
       FROM area
       WHERE locationId = ? AND LOWER(name) = LOWER(?)
       LIMIT 1`,
      [input.locationId, name]
    )
    if (duplicate && !duplicate.deletedAt) {
      throw new Error('An area with this name already exists')
    }

    const ts = now()
    const area = {
      id: duplicate?.id ?? input.id ?? newId(),
      locationId: input.locationId,
      name,
      position: input.position ?? 0,
      isActive: 1,
      version: duplicate ? nextVersion(duplicate.version) : 1,
      deviceId: input.deviceId ?? null,
      deletedAt: null,
      createdAt: duplicate?.createdAt ?? ts,
      updatedAt: ts
    }

    const tx = db.transaction(() => {
      this.upsert(area)
      addToOutbox('area', duplicate ? 'UPDATE' : 'CREATE', area)
    })
    tx()
    return area
  }

  updateLocal(input) {
    const existing = this.getById(input.id)
    if (!existing) throw new Error('Area not found')

    if (input.name) {
      const duplicate = db.get(
        `SELECT id FROM area WHERE locationId = ? AND LOWER(name) = LOWER(?) AND id != ? AND deletedAt IS NULL LIMIT 1`,
        [existing.locationId, input.name.trim(), input.id]
      )
      if (duplicate) throw new Error('An area with this name already exists')
    }

    // The floor plan is only replaced when one is sent (renaming an area keeps its plan).
    const layout =
      input.layout === undefined ? (existing.layout ?? null) : checkLayout(input.layout)

    const ts = now()
    const version = nextVersion(existing.version)
    db.run(
      `UPDATE area SET name = COALESCE(?, name), position = COALESCE(?, position), layout = ?, version = ?, updatedAt = ? WHERE id = ?`,
      [input.name?.trim() ?? null, input.position ?? null, layout, version, ts, input.id]
    )

    const updated = this.getById(input.id)
    addToOutbox('area', 'UPDATE', updated)
    return updated
  }

  deleteLocal(id) {
    const existing = this.getById(id)
    if (!existing) throw new Error('Area not found')

    const ts = now()
    const version = nextVersion(existing.version)

    // Unassign tables that reference this area. Each affected table's own
    // version is bumped and queued to the outbox individually — the raw bulk
    // UPDATE this used to be never told the backend, so the table stayed
    // bound to the deleted area server-side (and on every other device).
    const affectedTables = db.all(`SELECT id, version FROM restaurant_table WHERE areaId = ?`, [id])

    const tx = db.transaction(() => {
      for (const t of affectedTables) {
        db.run(
          `UPDATE restaurant_table SET areaId = NULL, area = NULL, version = ?, updatedAt = ? WHERE id = ?`,
          [nextVersion(t.version), ts, t.id]
        )
      }

      db.run(
        `UPDATE area SET deletedAt = ?, isActive = 0, version = ?, updatedAt = ? WHERE id = ?`,
        [ts, version, ts, id]
      )

      for (const t of affectedTables) {
        const updatedTable = db.get(`SELECT * FROM restaurant_table WHERE id = ?`, [t.id])
        if (updatedTable) addToOutbox('restaurant_table', 'UPDATE', updatedTable)
      }

      addToOutbox('area', 'DELETE', this.getById(id))
    })
    tx()

    return this.getById(id)
  }

  getUpdatedSince(since) {
    return db.all(`SELECT * FROM area WHERE updatedAt > ? ORDER BY updatedAt ASC`, [since])
  }
}
