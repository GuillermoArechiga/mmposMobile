// COPY of mmPosApp/src/main/db/services/order/creating.js (npm run engine). Do not edit here.
import { db } from '../../../../../platform/database.js'
import { now, newId } from '../serviceUtils.js'
import { queueOrderSync } from './orderSync.js'

/** Opening an order, and what it hangs from. */
export const orderCreating = {
  getExistingUser(id) {
    return db.get(`SELECT id FROM "user" WHERE id = ? AND deletedAt IS NULL LIMIT 1`, [id])
  },

  getExistingLocation(id) {
    return db.get(`SELECT id FROM location WHERE id = ? AND deletedAt IS NULL LIMIT 1`, [id])
  },

  getExistingShift(id) {
    return db.get(`SELECT id, locationId FROM shift WHERE id = ? AND deletedAt IS NULL LIMIT 1`, [
      id
    ])
  },

  // A terminal's cached "current shift" can go stale — e.g. a second window
  // left open from before a shift was closed keeps its own in-memory
  // reference, with nothing to invalidate it when the shift changes
  // elsewhere. Rather than trust the caller's shiftId blindly (which used to
  // let orders get silently misattributed to an already-closed shift for
  // hours), fall back to whichever shift is actually OPEN for this location.
  resolveOpenShiftId({ locationId, shiftId }) {
    const provided = db.get(`SELECT status FROM shift WHERE id = ? AND deletedAt IS NULL`, [
      shiftId
    ])
    if (provided?.status === 'OPEN') return shiftId

    const openShift = db.get(
      `SELECT id FROM shift
       WHERE locationId = ? AND status = 'OPEN' AND deletedAt IS NULL
       ORDER BY openedAt DESC LIMIT 1`,
      [locationId]
    )

    if (openShift && openShift.id !== shiftId) {
      console.warn(
        `⚠️ createOrder: shiftId ${shiftId} is not OPEN — using actual open shift ${openShift.id} for location ${locationId} instead`
      )
      return openShift.id
    }

    // No open shift found at all for this location — extremely unlikely
    // since the POS UI requires one before allowing sales, but don't block a
    // live sale over it; keep the caller's value as-is.
    return shiftId
  },

  getExistingTable(id) {
    return db.get(
      `SELECT id, locationId FROM restaurant_table WHERE id = ? AND deletedAt IS NULL LIMIT 1`,
      [id]
    )
  },

  async createOrder({ locationId, userId, userRole, shiftId, tableId }) {
    if (!locationId || !userId || !shiftId) {
      throw new Error('locationId, userId, and shiftId are required')
    }

    const resolvedShiftId = this.resolveOpenShiftId({ locationId, shiftId })

    // One open order per table: a second device that still shows it free gets the one already there. Nothing is
    // awaited between looking and inserting, so two of them cannot both find it free.
    if (tableId) {
      const open = db.get(
        `SELECT id FROM "order"
         WHERE tableId = ? AND status IN ('PENDING', 'IN_PROGRESS', 'SERVED', 'BILLING') AND deletedAt IS NULL
         ORDER BY createdAt DESC LIMIT 1`,
        [tableId]
      )
      if (open) return this.getById(open.id)
    }

    const id = newId()
    const ts = now()

    await db.run(
      `
      INSERT INTO "order" (
        id, locationId, userId, shiftId, tableId,
        status, subtotal, total,
        version, createdAt, updatedAt
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
      [id, locationId, userId, resolvedShiftId, tableId ?? null, 'IN_PROGRESS', 0, 0, 1, ts, ts]
    )

    const order = await this.getById(id)
    this.logOrderAudit({
      orderId: id,
      userId,
      userRole,
      action: 'ORDER_CREATED',
      entityType: 'ORDER',
      entityId: id,
      summary: 'Order created',
      after: this._snapshotOrder(order)
    })
    queueOrderSync({ ...order, _outboxAction: 'CREATE' })
    return order
  }
}
