// COPY of mmPosApp/src/main/db/services/kitchen/stations.js (npm run engine). Do not edit here.
import { db } from '../../../../../platform/database.js'
import { notifyDisplayChange } from '../../../lib/displayChangeEmitter.js'
import { newId, now } from '../serviceUtils.js'

export const KITCHEN_STATUSES = ['PENDING', 'IN_PROGRESS']
export const MAX_STATIONS = 12
export const MAX_STATION_NAME_LENGTH = 40

// ── Routing (pure) ───────────────────────────────────────────────────────────

/** The station that claims products of no category's station: the one marked default, else the first. */
export function defaultStationId(stations) {
  return stations.find((s) => s.isDefault)?.id ?? stations[0]?.id ?? null
}

/** Which station prepares a product of this category: the one that claimed it, else the default station. */
export function stationForCategory(categoryId, stations) {
  const claimed = categoryId ? stations.find((s) => s.categoryIds.includes(categoryId)) : null
  return claimed?.id ?? defaultStationId(stations)
}

/** Which station prepares a product: the one that chose the product itself, else its category's, else the default. */
export function stationForItem({ itemId, categoryId }, stations) {
  const chosen = itemId ? stations.find((s) => s.itemIds?.includes(itemId)) : null
  return chosen?.id ?? stationForCategory(categoryId, stations)
}

const cleanName = (value) =>
  String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim()

export const personName = (user) =>
  [user?.name, user?.lastName].filter(Boolean).join(' ').trim() || '—'

// ── Stations ─────────────────────────────────────────────────────────────────

export function listStations() {
  const stations = db.all(
    `SELECT id, name, position, isDefault FROM kitchen_station ORDER BY position ASC, name COLLATE NOCASE ASC`
  )
  const mapping = db.all(`SELECT categoryId, stationId FROM kitchen_station_category`)
  const products = db.all(`SELECT itemId, stationId FROM kitchen_station_item`)
  const printers = db.all(`SELECT stationId, printerId FROM kitchen_station_printer`)
  return stations.map((s) => ({
    id: s.id,
    name: s.name,
    position: s.position,
    isDefault: Boolean(s.isDefault),
    categoryIds: mapping.filter((m) => m.stationId === s.id).map((m) => m.categoryId),
    itemIds: products.filter((m) => m.stationId === s.id).map((m) => m.itemId),
    printerId: printers.find((p) => p.stationId === s.id)?.printerId ?? null
  }))
}

const idList = (ids) => [...new Set((ids ?? []).filter((id) => typeof id === 'string' && id))]

/**
 * Creates (no `id`) or updates a station: what it prepares (whole categories and single products, each belonging to
 * one station) and the printer of its tickets. A caller that does not know about products or the printer (it leaves
 * them out) keeps what the station had.
 */
export function saveStation({
  id,
  name,
  isDefault = false,
  categoryIds = [],
  itemIds,
  printerId
} = {}) {
  const clean = cleanName(name)
  if (!clean) throw new Error('NAME_REQUIRED')
  if (clean.length > MAX_STATION_NAME_LENGTH) throw new Error('NAME_TOO_LONG')
  const existing = listStations()
  if (existing.some((s) => s.id !== id && s.name.toLowerCase() === clean.toLowerCase())) {
    throw new Error('NAME_TAKEN')
  }
  if (!id && existing.length >= MAX_STATIONS) throw new Error('TOO_MANY_STATIONS')
  const categories = idList(categoryIds)

  const stationId = id ?? newId()
  const ts = now()
  db.transaction(() => {
    if (id) {
      if (!existing.some((s) => s.id === id)) throw new Error('STATION_NOT_FOUND')
      db.run(`UPDATE kitchen_station SET name = ?, isDefault = ?, updatedAt = ? WHERE id = ?`, [
        clean,
        isDefault ? 1 : 0,
        ts,
        id
      ])
    } else {
      const position = existing.reduce((max, s) => Math.max(max, s.position), -1) + 1
      db.run(
        `INSERT INTO kitchen_station (id, name, position, isDefault, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?)`,
        [stationId, clean, position, isDefault ? 1 : 0, ts, ts]
      )
    }
    if (isDefault) db.run(`UPDATE kitchen_station SET isDefault = 0 WHERE id != ?`, [stationId])
    // Its categories replace what it had, and leave whichever station had them before.
    db.run(`DELETE FROM kitchen_station_category WHERE stationId = ?`, [stationId])
    for (const categoryId of categories) {
      db.run(
        `INSERT INTO kitchen_station_category (categoryId, stationId) VALUES (?, ?)
         ON CONFLICT(categoryId) DO UPDATE SET stationId = excluded.stationId`,
        [categoryId, stationId]
      )
    }
    if (itemIds !== undefined) {
      db.run(`DELETE FROM kitchen_station_item WHERE stationId = ?`, [stationId])
      for (const itemId of idList(itemIds)) {
        db.run(
          `INSERT INTO kitchen_station_item (itemId, stationId) VALUES (?, ?)
           ON CONFLICT(itemId) DO UPDATE SET stationId = excluded.stationId`,
          [itemId, stationId]
        )
      }
    }
    if (printerId !== undefined) {
      db.run(`DELETE FROM kitchen_station_printer WHERE stationId = ?`, [stationId])
      if (printerId) {
        db.run(`INSERT INTO kitchen_station_printer (stationId, printerId) VALUES (?, ?)`, [
          stationId,
          printerId
        ])
      }
    }
  })()
  notifyDisplayChange({ kind: 'kitchen' })
  return listStations().find((s) => s.id === stationId)
}

export function deleteStation(id) {
  db.transaction(() => {
    db.run(`DELETE FROM kitchen_station_category WHERE stationId = ?`, [id])
    db.run(`DELETE FROM kitchen_station_item WHERE stationId = ?`, [id])
    db.run(`DELETE FROM kitchen_station_printer WHERE stationId = ?`, [id])
    db.run(`DELETE FROM kitchen_station WHERE id = ?`, [id])
  })()
  notifyDisplayChange({ kind: 'kitchen' })
  return true
}
