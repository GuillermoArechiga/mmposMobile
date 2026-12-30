// COPY of mmPosApp/src/main/db/services/kitchen.service.js (npm run engine). Do not edit here.
/**
 * The kitchen of this main POS: its stations (Cocina 1, Cocina 2, Barra...), which station prepares each product, the
 * board each kitchen display shows, and how far the kitchen is with every order: pending → preparing → ready →
 * delivered.
 *
 * Everything here is LOCAL to the main (not synced): how a location's kitchen is organised is that main's own setting.
 * With no stations the kitchen is one place that shows everything (what the app did before stations existed).
 */
import { db } from '../../../../platform/database.js'
import { notifyDisplayChange } from '../../lib/displayChangeEmitter.js'
import { CHEF_ROLE, KITCHEN_STAFF_ROLES } from '../../lib/stationChannels.js'
import { ConfigService } from './config.service.js'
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

/** Which station prepares a product: the one that chose the product itself, else its category's, else the default. */
export function stationForItem({ itemId, categoryId }, stations) {
  const chosen = itemId ? stations.find((s) => s.itemIds?.includes(itemId)) : null
  return chosen?.id ?? stationForCategory(categoryId, stations)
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

// ── How far each line is (pure) ──────────────────────────────────────────────

const EPSILON = 1e-6
const less = (a, b) => a < b - EPSILON

/**
 * What an order looks like on a kitchen screen, from its lines there: `{ status, items }`, or null when everything
 * was delivered. A line can be in two rows: one more of a product that is already done is a new row to prepare.
 *   PENDING      nobody started any of what is left to prepare
 *   IN_PROGRESS  something is being prepared
 *   READY        everything is done and waits to be taken to the customer
 */
export function kitchenCard(lines) {
  const items = []
  for (const line of lines) {
    const quantity = Number(line.quantity) || 0
    const ready = Math.min(line.readyQuantity ?? 0, quantity)
    const delivered = Math.min(line.deliveredQuantity ?? 0, ready)
    if (less(ready, quantity)) {
      items.push({
        line,
        quantity: quantity - ready,
        stage: less(ready, line.startedQuantity ?? 0) ? 'IN_PROGRESS' : 'PENDING'
      })
    }
    if (less(delivered, ready)) items.push({ line, quantity: ready - delivered, stage: 'READY' })
  }
  if (items.length === 0) return null
  const stages = items.map((item) => item.stage)
  const status = stages.every((stage) => stage === 'READY')
    ? 'READY'
    : stages.includes('IN_PROGRESS')
      ? 'IN_PROGRESS'
      : 'PENDING'
  return { status, items }
}

// ── The board ────────────────────────────────────────────────────────────────

const LINE_COLUMNS = `oi.id, oi.orderId, oi.itemId, oi.quantity, oi.soldByWeight, oi.notes, oi.createdAt, oi.updatedAt,
  i.name, i.categoryId, iv.name AS variationName,
  COALESCE(kl.startedQuantity, 0) AS startedQuantity, COALESCE(kl.readyQuantity, 0) AS readyQuantity,
  COALESCE(kl.deliveredQuantity, 0) AS deliveredQuantity, kl.userId, kl.startedAt, kl.readyAt`

const linesOf = (orderId) =>
  db.all(
    `SELECT ${LINE_COLUMNS}
     FROM order_item oi
     LEFT JOIN item i ON i.id = oi.itemId
     LEFT JOIN item_variation iv ON iv.id = oi.variationId
     LEFT JOIN kitchen_line kl ON kl.orderItemId = oi.id
     WHERE oi.orderId = ? AND oi.isActive = 1 AND oi.deletedAt IS NULL
     ORDER BY oi.createdAt ASC`,
    [orderId]
  )

/** The lines of an order a screen shows: a station's own, or all. A station that was deleted shows the whole kitchen. */
function linesAt(orderId, stationId, stations = listStations()) {
  const lines = linesOf(orderId)
  if (!stationId || !stations.some((s) => s.id === stationId)) return lines
  return lines.filter((line) => stationForItem(line, stations) === stationId)
}

const inKitchen = KITCHEN_STATUSES.map((status) => `'${status}'`).join(', ')

/** Who started what is being prepared, when someone said so with their PIN. */
function assigneeOf(lines) {
  const line = lines
    .filter((l) => l.userId && less(l.readyQuantity, l.quantity))
    .sort((a, b) => (a.startedAt ?? '').localeCompare(b.startedAt ?? ''))[0]
  if (!line) return null
  const user = db.get(`SELECT name, lastName, role FROM "user" WHERE id = ?`, [line.userId])
  return {
    id: line.userId,
    name: personName(user),
    role: user?.role ?? null,
    assignedAt: line.startedAt
  }
}

/** Since when the kitchen has this to do: the order's start, or for a second round, when it was added. */
function waitingSince(order, lines, card) {
  if (!lines.some((line) => line.readyQuantity > 0)) return order.createdAt
  const added = card.items
    .filter((item) => item.stage !== 'READY')
    .map(({ line }) => (line.readyQuantity > 0 ? line.updatedAt : line.createdAt))
    .filter(Boolean)
    .sort()
  return added[0] ?? order.createdAt
}

/**
 * The orders a kitchen display shows, the one waiting longest first. `stationId` limits it to what that station
 * prepares (an order with nothing for it is left out, and an order's lines are only the station's); without one it is
 * the whole kitchen.
 *
 * The `status` here is the kitchen's (see kitchenCard), not the order's: the POS marks every new order in progress.
 */
export function getKitchenBoard({ locationId = null, stationId = null } = {}) {
  const stations = listStations()
  const orders = db.all(
    `SELECT o.id, o.tableId, o.status, o.notes, o.createdAt, o.updatedAt, t.name AS tableName
     FROM "order" o
     LEFT JOIN restaurant_table t ON t.id = o.tableId
     WHERE o.status IN (${inKitchen})
       AND o.deletedAt IS NULL
       ${locationId ? 'AND o.locationId = ?' : ''}
     ORDER BY o.createdAt ASC`,
    locationId ? [locationId] : []
  )

  const scoped = stationId && stations.some((s) => s.id === stationId)
  const board = []
  for (const order of orders) {
    const lines = linesAt(order.id, stationId, stations)
    const card = kitchenCard(lines)
    // Everything delivered, or nothing for this station. A new order without products yet is still shown.
    if (!card && (scoped || lines.length > 0)) continue

    const items = (card?.items ?? []).map(({ line, quantity, stage }) => ({
      id: stage === 'READY' ? `${line.id}${READY_ROW}` : line.id,
      quantity,
      soldByWeight: Boolean(line.soldByWeight),
      stage,
      name: line.name,
      variationName: line.variationName,
      notes: line.notes,
      modifiers: db.all(
        `SELECT oim.action, m.name
         FROM order_item_modifier oim
         LEFT JOIN modifier m ON m.id = oim.modifierId
         WHERE oim.orderItemId = ? AND oim.deletedAt IS NULL`,
        [line.id]
      )
    }))
    const status = card?.status ?? 'PENDING'
    board.push({
      ...order,
      status,
      createdAt: card ? waitingSince(order, lines, card) : order.createdAt,
      readyAt: status === 'READY' ? lastReadyAt(lines) : null,
      items,
      assignedTo: status === 'IN_PROGRESS' ? assigneeOf(lines) : null
    })
  }
  return board.sort((a, b) => a.createdAt.localeCompare(b.createdAt))
}

const lastReadyAt = (lines) =>
  lines
    .map((line) => line.readyAt)
    .filter(Boolean)
    .sort()
    .at(-1) ?? null

/** How many things a quantity is to whoever counts them: "3 tacos" are 3, and "350 g of steak" is one. */
const units = (quantity, soldByWeight) =>
  less(0, quantity) ? (soldByWeight ? 1 : Math.ceil(quantity - EPSILON)) : 0

/** How many of a line are in each stage. */
function lineProgress(line) {
  const count = (quantity) => units(quantity, line.soldByWeight)
  const rows = kitchenCard([line])?.items ?? []
  const at = (stage) => count(rows.find((row) => row.stage === stage)?.quantity ?? 0)
  return {
    pending: at('PENDING'),
    preparing: at('IN_PROGRESS'),
    ready: at('READY'),
    delivered: count(Math.min(line.deliveredQuantity, line.readyQuantity, line.quantity))
  }
}

// ── Order tracking on the tills (Settings → Kitchens) ────────────────────────

const TRACKING_KEY = 'kitchen_order_tracking'
/** A kitchen screen asks for its board every 5 seconds: after this long without asking, it is closed. */
export const KITCHEN_SCREEN_WINDOW_MS = 20 * 1000
let screenSeenAt = null

const trackingOn = () => ConfigService.get(TRACKING_KEY) === '1'

const screenInUse = () =>
  screenSeenAt !== null && Date.now() - screenSeenAt <= KITCHEN_SCREEN_WINDOW_MS

/** Whether the tills show how far the kitchen is with each order, and whether a kitchen screen is open now. */
export const orderTracking = () => ({ enabled: trackingOn(), screenInUse: screenInUse() })

/** Turns it on or off. It stays on while a kitchen screen is open: what it marks has to reach the tills. */
export function setOrderTracking(enabled) {
  if (!enabled && screenInUse()) throw new Error('KITCHEN_SCREEN_IN_USE')
  ConfigService.set(TRACKING_KEY, enabled ? '1' : '0')
  notifyDisplayChange({ kind: 'both' })
  return orderTracking()
}

/** A kitchen screen is open: using one turns the tracking on. */
export function noteKitchenScreen() {
  screenSeenAt = Date.now()
  if (!trackingOn()) setOrderTracking(true)
}

export function __forgetKitchenScreenForTest() {
  screenSeenAt = null
}

/**
 * What a till says about an order's kitchen: null with the tracking off or while no kitchen screen has touched it,
 * else how many products are in each stage, in all and of each line. `status` is what matters most
 * now: READY as soon as something waits to be taken to the customer, even if the rest is still being prepared.
 */
export function kitchenStateOf(orderId) {
  if (!trackingOn()) return null
  const lines = linesOf(orderId)
  if (!lines.some((line) => line.startedQuantity > 0 || line.readyQuantity > 0)) return null
  const each = lines.map((line) => ({ orderItemId: line.id, ...lineProgress(line) }))
  const sum = (stage) => each.reduce((total, line) => total + line[stage], 0)
  const counts = {
    pending: sum('pending'),
    preparing: sum('preparing'),
    ready: sum('ready'),
    delivered: sum('delivered')
  }
  return {
    status: counts.ready
      ? 'READY'
      : counts.preparing
        ? 'IN_PROGRESS'
        : counts.pending
          ? 'PENDING'
          : 'DELIVERED',
    ...counts,
    readyAt: counts.ready ? lastReadyAt(lines) : null,
    lines: each
  }
}

// ── Moving an order along ────────────────────────────────────────────────────

export const KITCHEN_STEPS = ['start', 'ready', 'deliver', 'undo']

/** Forgets orders that are over. One on hold or asking for the bill can come back, so it is kept. */
function forgetFinishedOrders() {
  db.run(
    `DELETE FROM kitchen_line
     WHERE orderId NOT IN (
       SELECT id FROM "order" WHERE status NOT IN ('PAID', 'COMPLETED', 'CANCELED') AND deletedAt IS NULL
     )`
  )
}

const orderInKitchen = (orderId) =>
  db.get(`SELECT id FROM "order" WHERE id = ? AND deletedAt IS NULL AND status IN (${inKitchen})`, [
    orderId
  ])

function saveLine(line, changes) {
  const next = { ...line, ...changes }
  db.run(
    `INSERT INTO kitchen_line
       (orderItemId, orderId, startedQuantity, readyQuantity, deliveredQuantity, userId, startedAt, readyAt)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(orderItemId) DO UPDATE SET
       startedQuantity = excluded.startedQuantity, readyQuantity = excluded.readyQuantity,
       deliveredQuantity = excluded.deliveredQuantity, userId = excluded.userId,
       startedAt = excluded.startedAt, readyAt = excluded.readyAt`,
    [
      line.id,
      line.orderId,
      next.startedQuantity,
      next.readyQuantity,
      next.deliveredQuantity,
      next.userId ?? null,
      next.startedAt ?? null,
      next.readyAt ?? null
    ]
  )
}

const STEP_CHANGES = {
  start: (line, { ts, userId }) =>
    less(line.readyQuantity, line.quantity) && {
      startedQuantity: line.quantity,
      startedAt: line.startedAt ?? ts,
      userId: userId ?? line.userId
    },
  // All of it, or only `quantity` more ("one of the four tacos").
  ready: (line, { ts, quantity }) =>
    less(line.readyQuantity, line.quantity) && {
      startedQuantity: line.quantity,
      readyQuantity: quantity
        ? Math.min(line.quantity, line.readyQuantity + quantity)
        : line.quantity,
      startedAt: line.startedAt ?? ts,
      readyAt: ts
    },
  deliver: (line) =>
    less(line.deliveredQuantity, line.readyQuantity) && { deliveredQuantity: line.readyQuantity },
  // One step back: a ready order is being prepared again; one being prepared is pending again.
  undo: (line, { status }) =>
    status === 'READY'
      ? less(line.deliveredQuantity, line.readyQuantity) && {
          readyQuantity: line.deliveredQuantity,
          readyAt: null
        }
      : less(line.readyQuantity, line.quantity) && {
          startedQuantity: line.readyQuantity,
          startedAt: null,
          userId: null
        }
}

/** An order that is still open. What is ready can be taken to a table on hold or waiting to pay. */
const orderOpen = (orderId) =>
  db.get(
    `SELECT id FROM "order"
     WHERE id = ? AND deletedAt IS NULL AND status NOT IN ('PAID', 'COMPLETED', 'CANCELED')`,
    [orderId]
  )

/** The row of a card (see getKitchenBoard) a tap was on: its line and stage. */
const READY_ROW = ':ready'
const lineOfRow = (itemId) => String(itemId).replace(READY_ROW, '')

/**
 * Moves what a screen shows of an order along: start preparing it, mark it ready, delivered, or one step back. No
 * PIN: whoever is at the screen. With `itemId` (a row of the card) only that product moves, and `quantity` marks
 * ready only that many of it. `from` is the status the screen was showing, of the card or of the row; when another
 * screen moved it meanwhile the tap does nothing. Answers `{ ok, status }`, the card's (null once delivered), or
 * `{ ok: false, error }`.
 */
export function moveOrder({
  orderId,
  stationId = null,
  itemId = null,
  quantity = null,
  step,
  from = null,
  userId = null
}) {
  if (!KITCHEN_STEPS.includes(step)) return { ok: false, error: 'BAD_STEP' }
  if (!(step === 'deliver' ? orderOpen(orderId) : orderInKitchen(orderId))) {
    return { ok: false, error: 'ORDER_NOT_IN_KITCHEN' }
  }
  forgetFinishedOrders()

  const card = linesAt(orderId, stationId)
  const lines = itemId ? card.filter((line) => line.id === lineOfRow(itemId)) : card
  const moving = kitchenCard(lines)
  // One product can be in two rows, some ready and some not: the tap was on one of them.
  const status = itemId
    ? (moving?.items.find((row) => !from || row.stage === from)?.stage ?? null)
    : (moving?.status ?? null)
  if (from && from !== status) return { ok: true, status: kitchenCard(card)?.status ?? null }

  const ts = now()
  const only = Number(quantity) > 0 ? Number(quantity) : null
  db.transaction(() => {
    for (const line of lines) {
      const changes = STEP_CHANGES[step](line, { ts, status, userId, quantity: only })
      if (changes) saveLine(line, changes)
    }
  })()
  notifyDisplayChange({ kind: 'both' })
  return { ok: true, status: kitchenCard(linesAt(orderId, stationId))?.status ?? null }
}

// ── With a PIN (screens of version 8 and before) ─────────────────────────────

/**
 * `user` (checked by the caller: a PIN of someone active here) takes the order at the station. A cook cannot take what
 * someone else already has; a chef can take it over. Taking your own order again changes nothing.
 * Answers `{ ok, assignedTo }` or `{ ok: false, error, assignedTo }`.
 */
export function assignOrder({ orderId, stationId = null, user }) {
  if (!user || !KITCHEN_STAFF_ROLES.includes(user.role))
    return { ok: false, error: 'ROLE_NOT_ALLOWED' }
  if (!orderInKitchen(orderId)) return { ok: false, error: 'ORDER_NOT_IN_KITCHEN' }

  const current = assigneeOf(linesAt(orderId, stationId))
  if (current && current.id !== user.id && user.role !== CHEF_ROLE) {
    return { ok: false, error: 'ALREADY_ASSIGNED', assignedTo: current }
  }
  if (current?.id !== user.id) moveOrder({ orderId, stationId, step: 'start', userId: user.id })
  return { ok: true, assignedTo: assigneeOf(linesAt(orderId, stationId)) }
}

/** Lets go of an order: its own cook can, and a chef can release anyone's. */
export function releaseOrder({ orderId, stationId = null, user }) {
  if (!user || !KITCHEN_STAFF_ROLES.includes(user.role))
    return { ok: false, error: 'ROLE_NOT_ALLOWED' }
  const current = assigneeOf(linesAt(orderId, stationId))
  if (current && current.id !== user.id && user.role !== CHEF_ROLE) {
    return { ok: false, error: 'NOT_YOURS', assignedTo: current }
  }
  moveOrder({ orderId, stationId, step: 'undo', from: 'IN_PROGRESS' })
  return { ok: true, assignedTo: null }
}
