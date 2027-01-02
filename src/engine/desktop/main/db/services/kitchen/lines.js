// COPY of mmPosApp/src/main/db/services/kitchen/lines.js (npm run engine). Do not edit here.
import { db } from '../../../../../platform/database.js'
import { KITCHEN_STATUSES, stationForItem, personName, listStations } from './stations.js'

// ── How far each line is (pure) ──────────────────────────────────────────────

const EPSILON = 1e-6
export const less = (a, b) => a < b - EPSILON

// ── The board ────────────────────────────────────────────────────────────────

const LINE_COLUMNS = `oi.id, oi.orderId, oi.itemId, oi.quantity, oi.soldByWeight, oi.notes, oi.createdAt, oi.updatedAt,
  i.name, i.categoryId, iv.name AS variationName,
  COALESCE(kl.startedQuantity, 0) AS startedQuantity, COALESCE(kl.readyQuantity, 0) AS readyQuantity,
  COALESCE(kl.deliveredQuantity, 0) AS deliveredQuantity, kl.userId, kl.startedAt, kl.readyAt`

export const linesOf = (orderId) =>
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
export function linesAt(orderId, stationId, stations = listStations()) {
  const lines = linesOf(orderId)
  if (!stationId || !stations.some((s) => s.id === stationId)) return lines
  return lines.filter((line) => stationForItem(line, stations) === stationId)
}

export const inKitchen = KITCHEN_STATUSES.map((status) => `'${status}'`).join(', ')

/** Who started what is being prepared, when someone said so with their PIN. */
export function assigneeOf(lines) {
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

/** What the id of a row ends with when it is the finished part of its line (see kitchenCard). */
export const READY_ROW = ':ready'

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

/** Since when the kitchen has this to do: the order's start, or for a second round, when it was added. */
export function waitingSince(order, lines, card) {
  if (!lines.some((line) => line.readyQuantity > 0)) return order.createdAt
  const added = card.items
    .filter((item) => item.stage !== 'READY')
    .map(({ line }) => (line.readyQuantity > 0 ? line.updatedAt : line.createdAt))
    .filter(Boolean)
    .sort()
  return added[0] ?? order.createdAt
}

export const lastReadyAt = (lines) =>
  lines
    .map((line) => line.readyAt)
    .filter(Boolean)
    .sort()
    .at(-1) ?? null

/** How many things a quantity is to whoever counts them: "3 tacos" are 3, and "350 g of steak" is one. */
const units = (quantity, soldByWeight) =>
  less(0, quantity) ? (soldByWeight ? 1 : Math.ceil(quantity - EPSILON)) : 0

/** How many of a line are in each stage. */
export function lineProgress(line) {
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
