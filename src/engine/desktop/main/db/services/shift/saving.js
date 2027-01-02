// COPY of mmPosApp/src/main/db/services/shift/saving.js (npm run engine). Do not edit here.
import { db } from '../../../../../platform/database.js'
import { newId } from '../serviceUtils.js'

/** Writing a shift and its cash. */
export const shiftSaving = {
  async upsertShift(shift) {
    await db.run(
      `
      INSERT INTO shift (id, locationId, userId, status, openedAt, closedAt,
        version, deviceId, deletedAt, createdAt, updatedAt)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        locationId = excluded.locationId,
        userId = excluded.userId,
        status = excluded.status,
        openedAt = excluded.openedAt,
        closedAt = excluded.closedAt,
        version = excluded.version,
        deviceId = excluded.deviceId,
        deletedAt = excluded.deletedAt,
        updatedAt = excluded.updatedAt
    `,
      [
        shift.id,
        shift.locationId,
        shift.userId,
        shift.status,
        shift.openedAt,
        shift.closedAt ?? null,
        shift.version ?? 1,
        shift.deviceId ?? null,
        shift.deletedAt ?? null,
        shift.createdAt,
        shift.updatedAt
      ]
    )
  },

  async upsertCashSession(session) {
    if (!session?.shiftId) return

    await db.run(
      `
      INSERT INTO shift_cash_session (
        id, shiftId,
        openingCash, closingCash, expectedCash, difference,
        cashSales, cardSales, walletSales, otherSales,
        withdrawals, deposits,
        openedAt, closedAt, notes,
        version, deviceId, deletedAt, createdAt, updatedAt
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        shiftId = excluded.shiftId,
        openingCash = excluded.openingCash,
        closingCash = excluded.closingCash,
        expectedCash = excluded.expectedCash,
        difference = excluded.difference,
        cashSales = excluded.cashSales,
        cardSales = excluded.cardSales,
        walletSales = excluded.walletSales,
        otherSales = excluded.otherSales,
        withdrawals = excluded.withdrawals,
        deposits = excluded.deposits,
        openedAt = excluded.openedAt,
        closedAt = excluded.closedAt,
        notes = excluded.notes,
        version = excluded.version,
        deviceId = excluded.deviceId,
        deletedAt = excluded.deletedAt,
        updatedAt = excluded.updatedAt
    `,
      [
        session.id ?? newId(),
        session.shiftId,
        session.openingCash ?? null,
        session.closingCash ?? null,
        session.expectedCash ?? null,
        session.difference ?? null,
        session.cashSales ?? null,
        session.cardSales ?? null,
        session.walletSales ?? null,
        session.otherSales ?? null,
        session.withdrawals ?? null,
        session.deposits ?? null,
        session.openedAt,
        session.closedAt ?? null,
        session.notes ?? null,
        session.version ?? 1,
        session.deviceId ?? null,
        session.deletedAt ?? null,
        session.createdAt,
        session.updatedAt
      ]
    )
  },

  async upsertFull(payload) {
    await this.upsertShift(payload)
    if (payload.cashSession) {
      await this.upsertCashSession(payload.cashSession)
    }
    return this.getById(payload.id)
  }
}
