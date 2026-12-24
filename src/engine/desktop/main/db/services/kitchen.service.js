// COPY of mmPosApp/src/main/db/services/kitchen.service.js (npm run engine). Do not edit here.
/**
 * The kitchen of this main POS: its stations (Cocina 1, Cocina 2, Barra...), which station prepares each product
 * category, the board each kitchen display shows, and who is preparing which order.
 *
 * Everything here is LOCAL to the main (not synced): how a location's kitchen is organised is that main's own setting.
 * With no stations the kitchen is one place that shows everything (what the app did before stations existed).
 */
import { db } from '../../../../platform/database.js'
import { notifyDisplayChange } from '../../lib/displayChangeEmitter.js'
import { CHEF_ROLE, KITCHEN_STAFF_ROLES } from '../../lib/stationChannels.js'
import { newId, now } from './serviceUtils.js'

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

/** The key an assignment is stored under: the station, or '' for the whole kitchen. */
export const assignmentKey = (stationId) => stationId || ''

/**
 * Which of an order's assignments a display shows (`rows` oldest first). A station shows its own cook, else whoever
 * took the order for the whole kitchen; the whole kitchen shows that one, else any station's cook.
 */
export function pickAssignment(rows, stationId) {
  const at = (key) => rows.find((row) => row.stationId === key)
  const key = assignmentKey(stationId)
  return at(key) ?? (key ? at('') : rows[0]) ?? null
}

const cleanName = (value) =>
  String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim()

const personName = (user) => [user?.name, user?.lastName].filter(Boolean).join(' ').trim() || '—'

// ── Stations ─────────────────────────────────────────────────────────────────

export function listStations() {
  const stations = db.all(
    `SELECT id, name, position, isDefault FROM kitchen_station ORDER BY position ASC, name COLLATE NOCASE ASC`
  )
  const mapping = db.all(`SELECT categoryId, stationId FROM kitchen_station_category`)
  return stations.map((s) => ({
    id: s.id,
    name: s.name,
    position: s.position,
    isDefault: Boolean(s.isDefault),
    categoryIds: mapping.filter((m) => m.stationId === s.id).map((m) => m.categoryId)
  }))
}

/** Creates (no `id`) or updates a station and the categories it prepares. A category belongs to one station. */
export function saveStation({ id, name, isDefault = false, categoryIds = [] } = {}) {
  const clean = cleanName(name)
  if (!clean) throw new Error('NAME_REQUIRED')
  if (clean.length > MAX_STATION_NAME_LENGTH) throw new Error('NAME_TOO_LONG')
  const existing = listStations()
  if (existing.some((s) => s.id !== id && s.name.toLowerCase() === clean.toLowerCase())) {
    throw new Error('NAME_TAKEN')
  }
  if (!id && existing.length >= MAX_STATIONS) throw new Error('TOO_MANY_STATIONS')
  const categories = [...new Set((categoryIds ?? []).filter((c) => typeof c === 'string' && c))]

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
  })()
  notifyDisplayChange({ kind: 'kitchen' })
  return listStations().find((s) => s.id === stationId)
}

export function deleteStation(id) {
  db.transaction(() => {
    db.run(`DELETE FROM kitchen_station_category WHERE stationId = ?`, [id])
    db.run(`DELETE FROM kitchen_assignment WHERE stationId = ?`, [id])
    db.run(`DELETE FROM kitchen_station WHERE id = ?`, [id])
  })()
  notifyDisplayChange({ kind: 'kitchen' })
  return true
}

// ── The board ────────────────────────────────────────────────────────────────

/** Assignments with who each one is, oldest first. */
const assignmentRows = (where = '', params = []) =>
  db.all(
    `SELECT ka.orderId, ka.stationId, ka.userId, ka.assignedAt, u.name, u.lastName, u.role
     FROM kitchen_assignment ka LEFT JOIN "user" u ON u.id = ka.userId
     ${where} ORDER BY ka.assignedAt ASC`,
    params
  )

const toAssignee = (row) =>
  row
    ? { id: row.userId, name: personName(row), role: row.role ?? null, assignedAt: row.assignedAt }
    : null

/**
 * The orders a kitchen display shows, oldest first. `stationId` limits it to what that station prepares (an order with
 * nothing for it is left out, and an order's lines are only the station's); without one it is the whole kitchen. Each
 * order says who is preparing it at that station.
 *
 * The `status` here is the kitchen's, not the order's (the POS marks every new order in progress): `PENDING` until a
 * cook takes it, `IN_PROGRESS` while someone has it.
 */
export function getKitchenBoard({ locationId = null, stationId = null } = {}) {
  const stations = listStations()
  // A station that no longer exists (deleted since the display was set up) shows the whole kitchen.
  const scope = stationId && stations.some((s) => s.id === stationId) ? stationId : null
  const inClause = KITCHEN_STATUSES.map(() => '?').join(', ')
  const params = locationId ? [...KITCHEN_STATUSES, locationId] : [...KITCHEN_STATUSES]

  const orders = db.all(
    `SELECT o.id, o.tableId, o.status, o.notes, o.createdAt, o.updatedAt, t.name AS tableName
     FROM "order" o
     LEFT JOIN restaurant_table t ON t.id = o.tableId
     WHERE o.status IN (${inClause})
       AND o.deletedAt IS NULL
       ${locationId ? 'AND o.locationId = ?' : ''}
     ORDER BY o.createdAt ASC`,
    params
  )

  const assignments = Map.groupBy(assignmentRows(), (row) => row.orderId)

  const board = []
  for (const order of orders) {
    const lines = db.all(
      `SELECT oi.id, oi.quantity, oi.notes, i.name, i.categoryId, iv.name AS variationName
       FROM order_item oi
       LEFT JOIN item i ON i.id = oi.itemId
       LEFT JOIN item_variation iv ON iv.id = oi.variationId
       WHERE oi.orderId = ? AND oi.isActive = 1
       ORDER BY oi.createdAt ASC`,
      [order.id]
    )
    const mine = scope
      ? lines.filter((l) => stationForCategory(l.categoryId, stations) === scope)
      : lines
    if (scope && mine.length === 0) continue

    const items = mine.map((item) => ({
      id: item.id,
      quantity: item.quantity,
      name: item.name,
      variationName: item.variationName,
      notes: item.notes,
      modifiers: db.all(
        `SELECT oim.action, m.name
         FROM order_item_modifier oim
         LEFT JOIN modifier m ON m.id = oim.modifierId
         WHERE oim.orderItemId = ?`,
        [item.id]
      )
    }))

    const assignedTo = toAssignee(pickAssignment(assignments.get(order.id) ?? [], scope))
    board.push({ ...order, status: assignedTo ? 'IN_PROGRESS' : 'PENDING', items, assignedTo })
  }
  return board
}

// ── Who is preparing what ────────────────────────────────────────────────────

/** Forgets assignments of orders that left the kitchen (paid, served, canceled). */
function forgetFinishedOrders() {
  db.run(
    `DELETE FROM kitchen_assignment
     WHERE orderId NOT IN (
       SELECT id FROM "order" WHERE status IN (${KITCHEN_STATUSES.map(() => '?').join(', ')}) AND deletedAt IS NULL
     )`,
    KITCHEN_STATUSES
  )
}

const assignmentOf = (orderId, stationId) =>
  pickAssignment(assignmentRows('WHERE ka.orderId = ?', [orderId]), stationId)

const removeAssignment = ({ orderId, stationId }) =>
  db.run(`DELETE FROM kitchen_assignment WHERE orderId = ? AND stationId = ?`, [orderId, stationId])

const orderInKitchen = (orderId) =>
  db.get(
    `SELECT id FROM "order" WHERE id = ? AND deletedAt IS NULL AND status IN (${KITCHEN_STATUSES.map(() => '?').join(', ')})`,
    [orderId, ...KITCHEN_STATUSES]
  )

/**
 * `user` (checked by the caller: a PIN of someone active here) takes the order at the station. A cook cannot take what
 * someone else already has; a chef can take it over. Taking your own order again changes nothing.
 * Answers `{ ok, assignedTo }` or `{ ok: false, error, assignedTo }`.
 */
export function assignOrder({ orderId, stationId = null, user }) {
  if (!user || !KITCHEN_STAFF_ROLES.includes(user.role))
    return { ok: false, error: 'ROLE_NOT_ALLOWED' }
  if (!orderInKitchen(orderId)) return { ok: false, error: 'ORDER_NOT_IN_KITCHEN' }
  forgetFinishedOrders()

  const row = assignmentOf(orderId, stationId)
  const current = toAssignee(row)
  if (current && current.id !== user.id && user.role !== CHEF_ROLE) {
    return { ok: false, error: 'ALREADY_ASSIGNED', assignedTo: current }
  }
  if (!current || current.id !== user.id) {
    // A chef taking over replaces the assignment that was showing, wherever it was made.
    if (row) removeAssignment(row)
    db.run(
      `INSERT INTO kitchen_assignment (orderId, stationId, userId, assignedAt) VALUES (?, ?, ?, ?)
       ON CONFLICT(orderId, stationId) DO UPDATE SET userId = excluded.userId, assignedAt = excluded.assignedAt`,
      [orderId, assignmentKey(stationId), user.id, now()]
    )
    notifyDisplayChange({ kind: 'kitchen' })
  }
  return { ok: true, assignedTo: toAssignee(assignmentOf(orderId, stationId)) }
}

/** Lets go of an order: its own cook can, and a chef can release anyone's. */
export function releaseOrder({ orderId, stationId = null, user }) {
  if (!user || !KITCHEN_STAFF_ROLES.includes(user.role))
    return { ok: false, error: 'ROLE_NOT_ALLOWED' }
  const row = assignmentOf(orderId, stationId)
  const current = toAssignee(row)
  if (!current) return { ok: true, assignedTo: null }
  if (current.id !== user.id && user.role !== CHEF_ROLE) {
    return { ok: false, error: 'NOT_YOURS', assignedTo: current }
  }
  removeAssignment(row)
  notifyDisplayChange({ kind: 'kitchen' })
  return { ok: true, assignedTo: null }
}
