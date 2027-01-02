// COPY of mmPosApp/src/main/db/services/user/rfid.js (npm run engine). Do not edit here.
import { db } from '../../../../../platform/database.js'
import { now, nextVersion, addToOutbox } from '../serviceUtils.js'
import { toSyncPayload, addCredentialToOutbox } from './userSync.js'

/** RFID cards. */
export const userRfid = {
  async setRfid({ userId, rfidCode }) {
    if (!userId) throw new Error('User ID required')
    const code = rfidCode?.trim()
    if (!code) throw new Error('RFID code is required')

    const existing = await this.getById(userId)
    if (!existing) throw new Error('User not found')

    const updated = db.transaction(() => {
      db.run(`UPDATE "user" SET rfidCode = ?, version = ?, updatedAt = ? WHERE id = ?`, [
        code,
        nextVersion(existing.version),
        now(),
        userId
      ])
      const u = db.get(`SELECT * FROM "user" WHERE id = ? LIMIT 1`, [userId])
      addToOutbox('user', 'UPDATE', toSyncPayload(u))
      addCredentialToOutbox(userId, { rfidCode: u.rfidCode, updatedAt: u.updatedAt })
      return u
    })()
    return updated
  },

  async removeRfid(userId) {
    if (!userId) throw new Error('User ID required')

    const existing = await this.getById(userId)
    if (!existing) throw new Error('User not found')

    const updated = db.transaction(() => {
      db.run(`UPDATE "user" SET rfidCode = NULL, version = ?, updatedAt = ? WHERE id = ?`, [
        nextVersion(existing.version),
        now(),
        userId
      ])
      const u = db.get(`SELECT * FROM "user" WHERE id = ? LIMIT 1`, [userId])
      addToOutbox('user', 'UPDATE', toSyncPayload(u))
      addCredentialToOutbox(userId, { rfidCode: null, updatedAt: u.updatedAt })
      return u
    })()
    return updated
  },

  async getByRfid(rfidCode) {
    if (!rfidCode) return null
    return db.get(
      `SELECT * FROM "user" WHERE rfidCode = ? AND isActive = 1 AND deletedAt IS NULL LIMIT 1`,
      [rfidCode.trim()]
    )
  },

  async validateRfid(rfidCode) {
    if (!rfidCode) throw new Error('RFID_REQUIRED')
    const user = await this.getByRfid(rfidCode)
    if (!user) throw new Error('INVALID_RFID')
    return user
  },

  hasRfids() {
    const row = db.get(
      `SELECT 1 FROM "user" WHERE rfidCode IS NOT NULL AND isActive = 1 AND deletedAt IS NULL LIMIT 1`
    )
    return !!row
  }
}
