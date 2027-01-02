// COPY of mmPosApp/src/main/db/services/shift.service.js (npm run engine). Do not edit here.
import { db } from '../../../../platform/database.js'
import { now, nextVersion, addToOutbox, newId } from './serviceUtils.js'
import { notifyDisplayChange } from '../../lib/displayChangeEmitter.js'
import { shiftExpenses } from './shift/shared.js'
import { shiftReading } from './shift/reading.js'
import { shiftTotals } from './shift/totals.js'
import { shiftSaving } from './shift/saving.js'
import { shiftClosing } from './shift/closing.js'

export class ShiftService {
  async openShift({ locationId, userId, openingCash = 0 }) {
    const active = await this.getActive({ locationId })
    if (active) return active

    const id = newId()
    const cashSessionId = newId()
    const ts = now()

    const createShift = db.transaction(() => {
      db.run(
        `
        INSERT INTO shift (id, locationId, userId, status, openedAt, closedAt,
          version, deviceId, deletedAt, createdAt, updatedAt)
        VALUES (?, ?, ?, 'OPEN', ?, NULL, 1, NULL, NULL, ?, ?)
        `,
        [id, locationId, userId, ts, ts, ts]
      )

      db.run(
        `
        INSERT INTO shift_cash_session (
          id, shiftId, openingCash, closingCash, expectedCash, difference,
          cashSales, cardSales, walletSales, otherSales, withdrawals, deposits,
          openedAt, closedAt, notes, version, deviceId, deletedAt, createdAt, updatedAt
        )
        VALUES (?, ?, ?, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL,
          ?, NULL, NULL, 1, NULL, NULL, ?, ?)
        `,
        [cashSessionId, id, openingCash ?? 0, ts, ts, ts]
      )
    })

    createShift()

    const shift = await this.getById(id)
    addToOutbox('shift', 'OPEN', shift)
    notifyDisplayChange({ kind: 'pos' })
    return shift
  }

  async closeShift({ shiftId, closingCash = 0 }) {
    const ts = now()
    const shift = await this.getById(shiftId)
    if (!shift) throw new Error('Shift not found')
    if (shift.status !== 'OPEN') throw new Error('Shift is already closed')

    await this.assertCanCloseShift(shiftId)
    await this.cancelEmptyOrders(shiftId)
    // Another till may have added a product to one of them in the meantime.
    await this.assertCanCloseShift(shiftId)

    const totals = await this.getPaymentTotals(shiftId)
    const openingCash = Number(shift.cashSession?.openingCash ?? 0)
    const closing = Number(closingCash ?? 0)
    // Cash the cashier took out of the drawer during the shift (supplier,
    // ice...) is not in the drawer at closing, so it can't count as missing.
    const cashExpenses = shiftExpenses.total(shiftId)
    const expectedCash = openingCash + totals.cash - cashExpenses
    const difference = closing - expectedCash

    await db.run(
      `UPDATE shift SET status = 'CLOSED', closedAt = ?, updatedAt = ?, version = ? WHERE id = ?`,
      [ts, ts, nextVersion(shift.version), shiftId]
    )

    await db.run(
      `
      UPDATE shift_cash_session
      SET
        closingCash = ?,
        expectedCash = ?,
        difference = ?,
        cashSales = ?,
        cardSales = ?,
        walletSales = ?,
        otherSales = ?,
        withdrawals = ?,
        closedAt = ?,
        updatedAt = ?,
        version = ?
      WHERE shiftId = ?
      `,
      [
        closing,
        expectedCash,
        difference,
        totals.cash,
        totals.card,
        totals.wallet,
        totals.other,
        cashExpenses,
        ts,
        ts,
        nextVersion(shift.cashSession?.version),
        shiftId
      ]
    )

    const closed = await this.getById(shiftId)
    addToOutbox('shift', 'CLOSE', closed)
    notifyDisplayChange({ kind: 'pos' })
    return closed
  }
}

Object.assign(ShiftService.prototype, shiftReading, shiftTotals, shiftSaving, shiftClosing)
