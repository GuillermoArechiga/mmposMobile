// COPY of mmPosApp/src/main/db/services/maintenance/areas.js (npm run engine). Do not edit here.
import { db } from '../../../../../platform/database.js'
import { addToOutbox, newId, now } from '../serviceUtils.js'
import { addColumns, columnsOf, oncePerInstall } from './tables.js'

/** Queues a locally created area for upload, so the backend knows it before any table points at it. */
function queueAreaCreate(id) {
  const row = db.get(`SELECT * FROM area WHERE id = ? LIMIT 1`, [id])
  if (row) addToOutbox('area', 'CREATE', row)
}

/** The area of a location with that name, made (and queued) when there is none. Answers its id. */
function areaNamed(locationId, name) {
  const find = () =>
    db.get(`SELECT id FROM area WHERE locationId = ? AND LOWER(name) = LOWER(?) LIMIT 1`, [
      locationId,
      name
    ])
  const existing = find()
  if (existing) return existing.id
  const id = newId()
  const ts = now()
  db.run(
    `INSERT INTO area (id, locationId, name, version, createdAt, updatedAt) VALUES (?, ?, ?, 1, ?, ?)`,
    [id, locationId, name, ts, ts]
  )
  queueAreaCreate(id)
  return id
}

/** The area of a table used to be a free text: each different one becomes an area. */
export function turnTextAreasIntoAreas() {
  if (!addColumns('restaurant_table', { areaId: 'TEXT' }).length) return
  const texts = db.all(
    `SELECT DISTINCT locationId, TRIM(area) AS area
     FROM restaurant_table
     WHERE area IS NOT NULL AND TRIM(area) != '' AND deletedAt IS NULL`
  )
  for (const { locationId, area } of texts) {
    db.run(
      `UPDATE restaurant_table SET areaId = ? WHERE locationId = ? AND TRIM(area) = ? AND areaId IS NULL`,
      [areaNamed(locationId, area), locationId, area]
    )
  }
  if (texts.length)
    console.log(`✅ Migration: migrated ${texts.length} text area(s) to area records`)
}

/** A table without an area goes to "Main". */
export function giveEveryTableAnArea() {
  const locations = db.all(
    `SELECT DISTINCT locationId FROM restaurant_table WHERE areaId IS NULL AND deletedAt IS NULL`
  )
  for (const { locationId } of locations) {
    db.run(
      `UPDATE restaurant_table SET areaId = ?, area = 'Main' WHERE locationId = ? AND areaId IS NULL AND deletedAt IS NULL`,
      [areaNamed(locationId, 'Main'), locationId]
    )
  }
  if (locations.length)
    console.log(`✅ Migration: assigned unassigned tables to default "Main" area`)
}

// Older migrations and repairs here created area records from the tables' text areas without queuing them for
// upload, so the backend never had them. Any later change to one of those tables sent an areaId the backend did
// not know; it stored the table without its area and the next download wiped the area here too (all tables fell
// out of their area after rearranging them). Once per install, queue every area for upload: an area the backend
// already has is ignored there (same or older version).
export function uploadLocalOnlyAreas() {
  oncePerInstall('area_upload_v1', () => {
    const rows = db.all(`SELECT * FROM area WHERE deletedAt IS NULL`)
    for (const row of rows) addToOutbox('area', 'CREATE', row)
    if (rows.length) console.log(`✅ Migration: queued ${rows.length} area(s) for upload`)
  })
}

// A table the backend stored without its area (see uploadLocalOnlyAreas) still carries the area's name in
// `area`: deleting an area clears both, so a table with a name but no areaId lost it to that bug. Give it its area
// back and sync the fix.
export function restoreWipedTableAreas() {
  const rows = db.all(
    `SELECT rt.id, MIN(a.id) AS areaId
     FROM restaurant_table rt
     JOIN area a
       ON a.locationId = rt.locationId
      AND LOWER(a.name) = LOWER(TRIM(rt.area))
      AND a.deletedAt IS NULL
     WHERE rt.areaId IS NULL
       AND rt.deletedAt IS NULL
       AND rt.area IS NOT NULL
       AND TRIM(rt.area) != ''
     GROUP BY rt.id`
  )
  const ts = now()
  for (const { id, areaId } of rows) {
    const table = db.get(`SELECT version FROM restaurant_table WHERE id = ?`, [id])
    const area = db.get(`SELECT name FROM area WHERE id = ?`, [areaId])
    db.run(
      `UPDATE restaurant_table SET areaId = ?, area = ?, version = ?, updatedAt = ? WHERE id = ?`,
      [areaId, area.name, (table?.version ?? 0) + 1, ts, id]
    )
    addToOutbox(
      'restaurant_table',
      'UPDATE',
      db.get(`SELECT * FROM restaurant_table WHERE id = ?`, [id])
    )
  }
  if (rows.length) console.log(`✅ Repair: gave ${rows.length} table(s) their area back`)
}

/** Tables that point at an area this till does not have, and areas queued for upload that are gone. */
export function repairAreaReferences() {
  if (!columnsOf('restaurant_table').includes('areaId')) return

  const ts = now()
  const missingAreas = db.all(
    `SELECT
       rt.areaId,
       rt.locationId,
       COALESCE(NULLIF(TRIM(rt.area), ''), 'Main') AS name
     FROM restaurant_table rt
     LEFT JOIN area a ON a.id = rt.areaId
     WHERE rt.areaId IS NOT NULL
       AND rt.deletedAt IS NULL
       AND a.id IS NULL
     GROUP BY rt.areaId, rt.locationId, COALESCE(NULLIF(TRIM(rt.area), ''), 'Main')`
  )

  let created = 0
  let remapped = 0

  for (const area of missingAreas) {
    const existing = db.get(
      `SELECT id, name FROM area
       WHERE locationId = ?
         AND LOWER(name) = LOWER(?)
         AND deletedAt IS NULL
       LIMIT 1`,
      [area.locationId, area.name]
    )

    if (existing) {
      db.run(`UPDATE restaurant_table SET areaId = ?, area = ? WHERE areaId = ?`, [
        existing.id,
        existing.name,
        area.areaId
      ])
      remapped += 1
      continue
    }

    db.run(
      `INSERT OR IGNORE INTO area
         (id, locationId, name, position, isActive, version, deletedAt, createdAt, updatedAt)
       VALUES (?, ?, ?, 0, 1, 1, NULL, ?, ?)`,
      [area.areaId, area.locationId, area.name, ts, ts]
    )
    queueAreaCreate(area.areaId)
    created += 1
  }

  const orphanedAreaCreates = db.all(
    `SELECT id
     FROM outbox
     WHERE tableName = 'area'
       AND action = 'CREATE'
       AND processedAt IS NULL
       AND json_valid(payload)
       AND NOT EXISTS (
         SELECT 1
         FROM area
         WHERE area.id = json_extract(outbox.payload, '$.id')
       )`
  )

  if (orphanedAreaCreates.length > 0) {
    const placeholders = orphanedAreaCreates.map(() => '?').join(',')
    db.run(
      `DELETE FROM outbox WHERE id IN (${placeholders})`,
      orphanedAreaCreates.map((entry) => entry.id)
    )
  }

  if (created || remapped || orphanedAreaCreates.length) {
    console.log(
      `✅ Area repair: created ${created}, remapped ${remapped}, removed stale outbox ${orphanedAreaCreates.length}`
    )
  }
}
