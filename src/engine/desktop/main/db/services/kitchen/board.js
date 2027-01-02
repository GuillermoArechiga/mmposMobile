// COPY of mmPosApp/src/main/db/services/kitchen/board.js (npm run engine). Do not edit here.
import { db } from '../../../../../platform/database.js'
import { listStations } from './stations.js'
import {
  READY_ROW,
  kitchenCard,
  linesAt,
  inKitchen,
  assigneeOf,
  waitingSince,
  lastReadyAt
} from './lines.js'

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
