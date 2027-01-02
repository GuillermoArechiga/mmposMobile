// COPY of mmPosApp/src/main/db/services/maintenance/shifts.js (npm run engine). Do not edit here.
import { db } from '../../../../../platform/database.js'
import { addToOutbox, newId, now } from '../serviceUtils.js'
import { oncePerInstall, tableExists } from './tables.js'

/** A shift another device ran comes without its cash session: it gets an empty one. */
export function repairShiftCashSessions() {
  if (!tableExists('shift') || !tableExists('shift_cash_session')) return

  const rows = db.all(
    `
    SELECT s.id, s.openedAt, s.createdAt, s.updatedAt
    FROM shift s
    LEFT JOIN shift_cash_session scs ON scs.shiftId = s.id
    WHERE scs.id IS NULL
      AND s.deletedAt IS NULL
    `
  )

  if (!rows.length) return

  const ts = now()
  const insert = db.prepare(
    `
    INSERT INTO shift_cash_session (
      id, shiftId, openingCash, closingCash, expectedCash, difference,
      cashSales, cardSales, walletSales, otherSales, withdrawals, deposits,
      openedAt, closedAt, notes, version, deviceId, deletedAt, createdAt, updatedAt
    )
    VALUES (?, ?, 0, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL,
      ?, NULL, NULL, 1, NULL, NULL, ?, ?)
    `
  )

  const tx = db.transaction((missingRows) => {
    for (const row of missingRows) {
      insert.run(
        newId(),
        row.id,
        row.openedAt ?? row.createdAt ?? ts,
        row.createdAt ?? row.openedAt ?? ts,
        row.updatedAt ?? ts
      )
    }
  })

  tx(rows)
  console.log(`✅ Shift repair: created ${rows.length} missing cash session(s)`)
}

// Until 2026-11-11 every shift upload silently lost its nested cash session
// (normalizeForBackend dropped it), so the server has no
// opening cash, count or difference for any shift. Once per install, queue
// each CLOSED shift whose session this device really recorded so the
// backend can store it.
//
// Only closed sessions with a recorded count: devices also hold PLACEHOLDER
// sessions (repairShiftCashSessions, opening 0, nothing else) for shifts
// other devices ran — uploading those would plant fake zeros. An open shift
// is left alone: its CLOSE upload now carries the session anyway.
export function reuploadClosedCashSessions() {
  oncePerInstall('cash_session_reupload_v1', () => {
    const rows = db.all(
      `SELECT s.*, scs.id AS _csId
       FROM shift s
       JOIN shift_cash_session scs ON scs.shiftId = s.id
       WHERE s.status = 'CLOSED'
         AND s.deletedAt IS NULL
         AND scs.deletedAt IS NULL
         AND scs.closingCash IS NOT NULL
         AND scs.cashSales IS NOT NULL`
    )
    for (const { _csId, ...shift } of rows) {
      const cashSession = db.get(`SELECT * FROM shift_cash_session WHERE id = ? LIMIT 1`, [_csId])
      addToOutbox('shift', 'UPDATE', { ...shift, cashSession })
    }
    if (rows.length) {
      console.log(`✅ Migration: queued ${rows.length} closed shift cash session(s) for upload`)
    }
  })
}
