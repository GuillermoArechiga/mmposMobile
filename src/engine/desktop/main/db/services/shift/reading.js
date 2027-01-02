// COPY of mmPosApp/src/main/db/services/shift/reading.js (npm run engine). Do not edit here.
import { db } from '../../../../../platform/database.js'

/** Finding shifts. */
export const shiftReading = {
  async getById(id) {
    const shift = await db.get(`SELECT * FROM shift WHERE id = ? LIMIT 1`, [id])
    if (!shift) return null
    const cashSession = await db.get(`SELECT * FROM shift_cash_session WHERE shiftId = ?`, [id])
    return { ...shift, cashSession }
  },

  async getActive({ locationId }) {
    const shift = await db.get(
      `SELECT * FROM shift WHERE locationId = ? AND status = 'OPEN' AND deletedAt IS NULL LIMIT 1`,
      [locationId]
    )
    if (!shift) return null
    return this.getById(shift.id)
  },

  async getAll() {
    const shifts = await db.all(
      `SELECT * FROM shift WHERE deletedAt IS NULL ORDER BY openedAt DESC`
    )
    const result = []
    for (const s of shifts) {
      result.push(await this.getById(s.id))
    }
    return result
  },

  // `from`/`to` (ISO instants, the start and end of a local day computed by the
  // renderer) keep shifts that were open at any moment of that range — so a
  // night shift that crosses midnight shows on both days.
  async getHistory(locationId, page = 1, pageSize = 10, { from = null, to = null } = {}) {
    const clauses = ['deletedAt IS NULL']
    const baseArgs = []
    if (locationId) {
      clauses.push('locationId = ?')
      baseArgs.push(locationId)
    }
    if (from && to) {
      clauses.push('datetime(openedAt) < datetime(?)')
      clauses.push('(closedAt IS NULL OR datetime(closedAt) >= datetime(?))')
      baseArgs.push(to, from)
    }
    const where = clauses.join(' AND ')

    const countRow = await db.get(`SELECT COUNT(*) AS total FROM shift WHERE ${where}`, baseArgs)
    const total = Number(countRow?.total ?? 0)
    const totalPages = Math.max(1, Math.ceil(total / pageSize))
    const safePage = Math.min(Math.max(1, page), totalPages)
    const offset = (safePage - 1) * pageSize

    const rows = await db.all(
      `SELECT * FROM shift WHERE ${where} ORDER BY openedAt DESC LIMIT ? OFFSET ?`,
      [...baseArgs, pageSize, offset]
    )

    const items = []
    for (const s of rows) {
      const shift = await this.getById(s.id)
      const totals = await this.getPaymentTotals(s.id)
      const openedBy = s.userId
        ? await db.get(
            `SELECT id, name, lastName, role FROM "user" WHERE id = ? AND deletedAt IS NULL LIMIT 1`,
            [s.userId]
          )
        : null
      const orders = await this.getOrdersForShift(s.id)
      const expenses = this.getExpenses(s.id)
      items.push({ ...shift, totals, openedBy, orders, expenses })
    }

    return { items, total, page: safePage, pageSize, totalPages }
  },

  async getUpdatedSince(since) {
    const shifts = await db.all(`SELECT * FROM shift WHERE updatedAt > ? ORDER BY updatedAt ASC`, [
      since
    ])
    const result = []
    for (const s of shifts) {
      result.push(await this.getById(s.id))
    }
    return result
  }
}
