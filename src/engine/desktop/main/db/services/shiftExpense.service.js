// COPY of mmPosApp/src/main/db/services/shiftExpense.service.js (npm run engine). Do not edit here.
import { db } from '../../../../platform/database.js'
import { now, nextVersion, newId, addToOutbox } from './serviceUtils.js'
import { checkExpenseAmount } from '../../../shared/orderEntryLimits.js'

const MAX_NOTE = 300
const ADMIN_ROLES = ['ADMIN', 'SUPER_ADMIN']

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100

/**
 * Cash a cashier took out of the drawer during the shift (paying a supplier,
 * buying ice...). Each expense reduces the shift's expected cash, so the
 * closing count can be compared with what should really be in the drawer.
 *
 * Expenses can only be added or removed while the shift is OPEN — once it is
 * closed its cash figures are final.
 */
export class ShiftExpenseService {
  // Live (not removed) expenses of a shift, oldest first, with the author's name.
  list(shiftId) {
    if (!shiftId) return []
    return db.all(
      `SELECT e.id, e.shiftId, e.userId, e.amount, e.note, e.createdAt,
              u.name AS userName, u.lastName AS userLastName
       FROM shift_expense e
       LEFT JOIN "user" u ON u.id = e.userId
       WHERE e.shiftId = ? AND e.deletedAt IS NULL
       ORDER BY e.createdAt ASC`,
      [shiftId]
    )
  }

  total(shiftId) {
    if (!shiftId) return 0
    const row = db.get(
      `SELECT COALESCE(SUM(amount), 0) AS total
       FROM shift_expense WHERE shiftId = ? AND deletedAt IS NULL`,
      [shiftId]
    )
    return round2(row?.total ?? 0)
  }

  _openShift(shiftId) {
    const shift = db.get(`SELECT id, status FROM shift WHERE id = ? AND deletedAt IS NULL`, [
      shiftId
    ])
    if (!shift) throw new Error('Shift not found')
    if (shift.status !== 'OPEN')
      throw new Error('Expenses cannot be changed after the shift is closed')
    return shift
  }

  add({ shiftId, amount, note, userId }) {
    if (!userId) throw new Error('userId is required')
    const problem = checkExpenseAmount(amount)
    if (problem === 'tooLarge') {
      throw new Error('Amount is too large — check it was not a scanned barcode')
    }
    if (problem) throw new Error('Enter an amount greater than 0')

    this._openShift(shiftId)

    const ts = now()
    const row = {
      id: newId(),
      shiftId,
      userId,
      amount: round2(amount),
      note:
        String(note ?? '')
          .trim()
          .slice(0, MAX_NOTE) || null,
      version: 1,
      deviceId: null,
      deletedAt: null,
      createdAt: ts,
      updatedAt: ts
    }

    db.run(
      `INSERT INTO shift_expense
         (id, shiftId, userId, amount, note, version, deviceId, deletedAt, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        row.id,
        row.shiftId,
        row.userId,
        row.amount,
        row.note,
        row.version,
        row.deviceId,
        row.deletedAt,
        row.createdAt,
        row.updatedAt
      ]
    )
    addToOutbox('shift_expense', 'CREATE', row)
    return row
  }

  // Only the person who recorded it, or an admin, may remove an expense.
  remove({ id, userId, userRole }) {
    const existing = db.get(`SELECT * FROM shift_expense WHERE id = ? AND deletedAt IS NULL`, [id])
    if (!existing) throw new Error('Expense not found')

    this._openShift(existing.shiftId)

    if (existing.userId !== userId && !ADMIN_ROLES.includes(userRole)) {
      throw new Error('Only the person who recorded this expense or an admin can remove it')
    }

    const ts = now()
    const version = nextVersion(existing.version)
    db.run(`UPDATE shift_expense SET deletedAt = ?, updatedAt = ?, version = ? WHERE id = ?`, [
      ts,
      ts,
      version,
      id
    ])
    addToOutbox('shift_expense', 'DELETE', { ...existing, deletedAt: ts, updatedAt: ts, version })
    return { id }
  }
}
