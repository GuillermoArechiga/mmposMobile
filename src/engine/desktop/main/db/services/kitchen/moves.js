// COPY of mmPosApp/src/main/db/services/kitchen/moves.js (npm run engine). Do not edit here.
import { db } from '../../../../../platform/database.js'
import { notifyDisplayChange } from '../../../lib/displayChangeEmitter.js'
import { CHEF_ROLE, KITCHEN_STAFF_ROLES } from '../../../lib/stationAccess/roles.js'
import { now } from '../serviceUtils.js'
import { READY_ROW, assigneeOf, inKitchen, kitchenCard, less, linesAt } from './lines.js'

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
