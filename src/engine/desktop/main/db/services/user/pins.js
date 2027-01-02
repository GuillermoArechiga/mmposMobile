// COPY of mmPosApp/src/main/db/services/user/pins.js (npm run engine). Do not edit here.
import { db } from '../../../../../platform/database.js'
import bcrypt from '../../../../../platform/bcrypt.js'
import { now, addToOutbox } from '../serviceUtils.js'
import { toSyncPayload, addCredentialToOutbox } from './userSync.js'
import { DEFAULT_PIN, KITCHEN_ONLY_ROLES } from './roles.js'

/** PINs: finding who one belongs to, and setting it. */
export const userPins = {
  async getByPin(pin) {
    // Scope to the device's location so same PIN can exist across locations.
    const locationId = this.getDeviceLocationId()
    return this.findUserByPin(pin, { locationId: locationId ?? undefined })
  },

  getDeviceLocationId() {
    try {
      return this.deviceService.getSelf()?.locationId ?? null
    } catch {
      return null
    }
  },

  usersWithPin(locationId) {
    // When locationId is provided, match users in that location OR users with no location (admins).
    // When undefined (not scoped), check all users globally.
    return locationId !== undefined
      ? db.all(
          `SELECT * FROM "user"
           WHERE isActive = 1 AND deletedAt IS NULL AND pinHash IS NOT NULL
             AND (locationId = ? OR locationId IS NULL)
           ORDER BY updatedAt DESC`,
          [locationId]
        )
      : db.all(
          `SELECT * FROM "user" WHERE isActive = 1 AND deletedAt IS NULL AND pinHash IS NOT NULL ORDER BY updatedAt DESC`
        )
  },

  async findUserByPin(pin, { excludeUserId = null, locationId = undefined } = {}) {
    if (!pin) return null

    for (const user of this.usersWithPin(locationId)) {
      if (excludeUserId && user.id === excludeUserId) continue
      const valid = await bcrypt.compare(pin, user.pinHash)
      if (valid) return user
    }

    return null
  },

  async validatePin(pin) {
    if (!pin) throw new Error('PIN_REQUIRED')
    if (pin === DEFAULT_PIN && (await this.peopleWithDefaultPin()).length > 0) {
      throw new Error('PIN_IS_DEFAULT')
    }
    const user = await this.getByPin(pin)
    if (!user) throw new Error('INVALID_PIN')
    return user
  },

  /** Who works here and never changed the default PIN. It does not say which of them is typing it. */
  async peopleWithDefaultPin() {
    const found = []
    for (const user of this.usersWithPin(this.getDeviceLocationId() ?? undefined)) {
      if (KITCHEN_ONLY_ROLES.includes(user.role)) continue
      if (!(await bcrypt.compare(DEFAULT_PIN, user.pinHash))) continue
      const name = [user.name, user.lastName].filter(Boolean).join(' ')
      found.push({ id: user.id, name, role: user.role })
    }
    return found.sort((a, b) => a.name.localeCompare(b.name))
  },

  /** Someone who still has the default PIN says who they are and gets their own. Refused for anyone else. */
  async replaceDefaultPin({ userId, pin }) {
    const people = await this.peopleWithDefaultPin()
    if (!people.some((person) => person.id === userId)) throw new Error('INVALID_PIN')
    await this.setPin({ userId, pin })
    return true
  },

  hasPins() {
    const row = db.get(
      `SELECT 1 FROM "user" WHERE pinHash IS NOT NULL AND isActive = 1 AND deletedAt IS NULL LIMIT 1`
    )
    return !!row
  },

  async setPin({ userId, pin }) {
    if (!userId) throw new Error('User ID required')
    if (!pin || !/^\d{4}$/.test(pin)) throw new Error('PIN must be exactly 4 digits')
    if (pin === DEFAULT_PIN) throw new Error('PIN_NOT_ALLOWED')

    const existing = await this.getById(userId)
    if (!existing) throw new Error('User not found')

    // Check uniqueness within the same location (or globally for unassigned users).
    const duplicate = await this.findUserByPin(pin, {
      excludeUserId: userId,
      locationId: existing.locationId ?? undefined
    })
    if (duplicate) throw new Error('pinAlreadyAssigned')

    const pinHash = await bcrypt.hash(pin, 10)
    const updated = await this.updateLocal({ id: userId, pinHash })
    // Credential slot is separate so it is never overwritten by a concurrent
    // general-field update that has pinHash = null locally.
    addCredentialToOutbox(userId, { pinHash: updated.pinHash, updatedAt: updated.updatedAt })
    return updated
  },

  async clearPin({ userId }) {
    if (!userId) throw new Error('User ID required')
    const existing = await this.getById(userId)
    if (!existing) throw new Error('User not found')

    const updatedAt = now()
    const updated = db.transaction(() => {
      db.run(`UPDATE "user" SET pinHash = NULL, updatedAt = ? WHERE id = ?`, [updatedAt, userId])
      const u = db.get(`SELECT * FROM "user" WHERE id = ? LIMIT 1`, [userId])
      addToOutbox('user', 'UPDATE', toSyncPayload(u))
      addCredentialToOutbox(userId, { pinHash: null, updatedAt: u.updatedAt })
      return u
    })()
    return updated
  },

  // The server no longer accepts this person: their PIN and card stop opening this till. Nothing is queued — the
  // server already knows, and what it has for them comes back with the next download.
  turnOffSignIn(userId) {
    if (!userId) return
    db.run(`UPDATE "user" SET pinHash = NULL, rfidCode = NULL, isActive = 0 WHERE id = ?`, [userId])
  }
}
