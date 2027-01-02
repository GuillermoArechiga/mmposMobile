// COPY of mmPosApp/src/main/db/services/user.service.js (npm run engine). Do not edit here.
import { db } from '../../../../platform/database.js'
import { DeviceService } from './device.service.js'
import { normalizeEmail, userRows } from './user/userRows.js'
import { userPins } from './user/pins.js'
import { userRfid } from './user/rfid.js'
import { userStaff } from './user/staff.js'

export class UserService {
  constructor({ deviceService = new DeviceService() } = {}) {
    this.deviceService = deviceService
  }

  async getAll({ activeOnly = false, locationId = null, deleted = false } = {}) {
    const conditions = [`u.deletedAt IS ${deleted ? 'NOT NULL' : 'NULL'}`]
    const params = []
    if (activeOnly) conditions.push('u.isActive = 1')
    if (locationId) {
      conditions.push('u.locationId = ?')
      params.push(locationId)
    }
    return db.all(
      `SELECT u.*, l.name AS locationName
       FROM "user" u
       LEFT JOIN location l ON u.locationId = l.id
       WHERE ${conditions.join(' AND ')}
       ORDER BY u.updatedAt DESC`,
      params
    )
  }

  async getById(id) {
    return db.get(`SELECT * FROM "user" WHERE id = ? LIMIT 1`, [id])
  }

  async exists(id) {
    if (!id) return false
    return !!db.get(`SELECT id FROM "user" WHERE id = ? LIMIT 1`, [id])
  }

  async getByEmail(email) {
    return db.get(`SELECT * FROM "user" WHERE email = ? AND deletedAt IS NULL LIMIT 1`, [
      normalizeEmail(email)
    ])
  }

  async getActiveUsers() {
    return db.all(`SELECT * FROM "user" WHERE isActive = 1 AND deletedAt IS NULL ORDER BY name ASC`)
  }

  upsert(user) {
    return userRows.save(user)
  }

  bulkUpsert(list = []) {
    return userRows.saveAll(list)
  }

  getUpdatedSince(since) {
    return db.all(`SELECT * FROM "user" WHERE updatedAt > ? ORDER BY updatedAt ASC`, [since])
  }
}

Object.assign(UserService.prototype, userPins, userRfid, userStaff)
