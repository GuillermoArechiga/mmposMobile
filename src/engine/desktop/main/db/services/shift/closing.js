// COPY of mmPosApp/src/main/db/services/shift/closing.js (npm run engine). Do not edit here.
import { db } from '../../../../../platform/database.js'
import { orderService, OPEN_STATUSES, HAS_CONTENT } from './shared.js'

/** What must be settled before a shift closes. */
export const shiftClosing = {
  // Orders left empty (every product was removed) do not count: closing the shift cancels them.
  async getPendingOrderCount(shiftId) {
    if (!shiftId) return 0

    const row = await db.get(
      `
      SELECT COUNT(*) AS count
      FROM "order"
      WHERE shiftId = ?
        AND deletedAt IS NULL
        AND status IN ${OPEN_STATUSES}
        AND ${HAS_CONTENT}
      `,
      [shiftId]
    )

    return Number(row?.count ?? 0)
  },

  async cancelEmptyOrders(shiftId) {
    const empty = db.all(
      `SELECT id FROM "order"
       WHERE shiftId = ? AND deletedAt IS NULL AND status IN ${OPEN_STATUSES} AND NOT ${HAS_CONTENT}`,
      [shiftId]
    )
    for (const { id } of empty) await orderService.cancelIfEmpty(id)
  },

  async assertCanCloseShift(shiftId) {
    const pendingCount = await this.getPendingOrderCount(shiftId)

    if (pendingCount > 0) {
      throw new Error(
        `Cannot close shift with ${pendingCount} pending order${pendingCount === 1 ? '' : 's'}. Finish or cancel all orders before closing the shift.`
      )
    }
  }
}
