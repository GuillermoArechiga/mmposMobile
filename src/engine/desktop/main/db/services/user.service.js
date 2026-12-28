// COPY of mmPosApp/src/main/db/services/user.service.js (npm run engine). Do not edit here.
import { db } from '../../../../platform/database.js'
import bcrypt from '../../../../platform/bcrypt.js'
import { now, toDbBool, nextVersion, addToOutbox } from './serviceUtils.js'
import { DeviceService } from './device.service.js'

// passwordHash, pinHash, rfidCode are stripped from general update payloads.
// Credential changes use addCredentialToOutbox() so they get their own outbox
// slot and never collide with (or get overwritten by) a concurrent field update.
function toSyncPayload(user) {
  const rest = { ...user }
  delete rest.passwordHash
  delete rest.pinHash
  delete rest.rfidCode
  delete rest.language
  return rest
}

function addCredentialToOutbox(userId, fields) {
  addToOutbox('user', 'UPDATE', { id: userId, ...fields }, { slotKey: `user-credential:${userId}` })
}

function normalizeEmail(email) {
  return email?.toLowerCase().trim() ?? null
}

/** The PIN every administrator starts with (sync.service.js): known to anyone, and the same for all of them. */
export const DEFAULT_PIN = '0000'
// Cooks never unlock a till, and a kitchen display has nowhere to choose a new PIN.
const KITCHEN_ONLY_ROLES = ['CHEF', 'KITCHEN_HELPER']

const DELETE_ROLES = ['SUPER_ADMIN', 'ADMIN']

// Mirrors the backend's ROLE_HIERARCHY/canModifyTarget (user.service.js) so a
// blocked edit never reaches the outbox and gets rejected on every sync retry.
const ROLE_HIERARCHY = {
  SUPER_ADMIN: 5,
  ADMIN: 4,
  MANAGER: 3,
  CASHIER: 2,
  WAITER: 1,
  ACCOUNTER: 1,
  CHEF: 1,
  KITCHEN_HELPER: 1
}

function normalizeTimestamp(value) {
  if (!value) return now()
  if (value instanceof Date) return value.toISOString()
  return String(value)
}

export class UserService {
  constructor({ deviceService = new DeviceService() } = {}) {
    this.deviceService = deviceService
  }

  normalizeUser(user = {}) {
    return {
      ...user,
      email: normalizeEmail(user.email),
      phone: user.phone?.trim() ?? null,
      phonePrefix: user.phonePrefix?.trim() ?? null,
      passwordHash: user.passwordHash ?? null,
      pinHash: user.pinHash ?? null,
      rfidCode: user.rfidCode?.trim() || null,
      businessId: user.businessId ?? null,
      locationId: user.locationId ?? null,
      twoFactorEnabled: toDbBool(user.twoFactorEnabled, 0),
      isActive: toDbBool(user.isActive, 1),
      validated: toDbBool(user.validated, 0),
      version: user.version ?? 1,
      deviceId: user.deviceId ?? null,
      deletedAt: user.deletedAt ?? null,
      createdAt: normalizeTimestamp(user.createdAt),
      updatedAt: normalizeTimestamp(user.updatedAt)
    }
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

  async getByPin(pin) {
    // Scope to the device's location so same PIN can exist across locations.
    const locationId = this.getDeviceLocationId()
    return this.findUserByPin(pin, { locationId: locationId ?? undefined })
  }

  getDeviceLocationId() {
    try {
      return this.deviceService.getSelf()?.locationId ?? null
    } catch {
      return null
    }
  }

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
  }

  async findUserByPin(pin, { excludeUserId = null, locationId = undefined } = {}) {
    if (!pin) return null

    for (const user of this.usersWithPin(locationId)) {
      if (excludeUserId && user.id === excludeUserId) continue
      const valid = await bcrypt.compare(pin, user.pinHash)
      if (valid) return user
    }

    return null
  }

  async validatePin(pin) {
    if (!pin) throw new Error('PIN_REQUIRED')
    if (pin === DEFAULT_PIN && (await this.peopleWithDefaultPin()).length > 0) {
      throw new Error('PIN_IS_DEFAULT')
    }
    const user = await this.getByPin(pin)
    if (!user) throw new Error('INVALID_PIN')
    return user
  }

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
  }

  /** Someone who still has the default PIN says who they are and gets their own. Refused for anyone else. */
  async replaceDefaultPin({ userId, pin }) {
    const people = await this.peopleWithDefaultPin()
    if (!people.some((person) => person.id === userId)) throw new Error('INVALID_PIN')
    await this.setPin({ userId, pin })
    return true
  }

  hasPins() {
    const row = db.get(
      `SELECT 1 FROM "user" WHERE pinHash IS NOT NULL AND isActive = 1 AND deletedAt IS NULL LIMIT 1`
    )
    return !!row
  }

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
  }

  // The server no longer accepts this person: their PIN and card stop opening this till. Nothing is queued — the
  // server already knows, and what it has for them comes back with the next download.
  turnOffSignIn(userId) {
    if (!userId) return
    db.run(`UPDATE "user" SET pinHash = NULL, rfidCode = NULL, isActive = 0 WHERE id = ?`, [userId])
  }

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
  }

  /** The business of this till. */
  ownBusinessId() {
    const business = db.get(
      `SELECT id FROM business WHERE deletedAt IS NULL ORDER BY updatedAt DESC LIMIT 1`
    )
    return business?.id ?? null
  }

  /** People added on a till used to be saved without a business: they belong to the till's. */
  sameBusiness(actor, target) {
    return !target.businessId || actor.businessId === target.businessId
  }

  async createLocal(input) {
    const timestamp = now()

    const user = this.normalizeUser({
      id: input.id,
      name: input.name ?? null,
      lastName: input.lastName ?? null,
      email: input.email ?? null,
      phone: input.phone ?? null,
      phonePrefix: input.phonePrefix ?? null,
      passwordHash: input.passwordHash ?? null,
      pinHash: input.pinHash ?? null,
      rfidCode: input.rfidCode ?? null,
      role: input.role ?? 'CASHIER',
      twoFactorEnabled: 0,
      twoFactorMethod: null,
      twoFactorSecret: null,
      businessId: input.businessId ?? this.ownBusinessId(),
      locationId: input.locationId ?? null,
      isActive: 1,
      validated: 0,
      version: 1,
      deviceId: input.deviceId ?? null,
      deletedAt: null,
      createdAt: timestamp,
      updatedAt: timestamp
    })

    const created = db.transaction(() => {
      this.upsert(user)
      const c = db.get(`SELECT * FROM "user" WHERE id = ? LIMIT 1`, [user.id])
      addToOutbox('user', 'CREATE', toSyncPayload(c))
      return c
    })()
    return created
  }

  canModifyTarget(actor, target) {
    if (actor.role === 'SUPER_ADMIN') return true
    return (
      actor.role === 'ADMIN' &&
      this.sameBusiness(actor, target) &&
      ROLE_HIERARCHY[target.role] < ROLE_HIERARCHY.ADMIN
    )
  }

  // actingUserId is only supplied by the renderer's Users edit screen. Internal
  // callers (setPin, setRfid, sync pull-down, etc.) omit it and are trusted.
  async assertCanEditUser(actingUserId, target) {
    if (!actingUserId || actingUserId === target.id) return

    const actor = await this.getById(actingUserId)
    if (!actor || actor.deletedAt || !this.canModifyTarget(actor, target)) {
      throw new Error('notAuthorizedToEdit')
    }
  }

  async updateLocal(input, { actingUserId } = {}) {
    const existing = await this.getById(input.id)
    if (!existing) throw new Error('User not found')
    await this.assertCanEditUser(actingUserId, existing)

    const updatedAt = now()
    const version = input.version ?? nextVersion(existing.version)

    // Allow explicitly clearing locationId (null) vs preserving existing (key absent)
    const locationId = 'locationId' in input ? input.locationId || null : existing.locationId

    const updated = db.transaction(() => {
      db.run(
        `
        UPDATE "user"
        SET
          name = COALESCE(?, name),
          lastName = COALESCE(?, lastName),
          email = COALESCE(?, email),
          phone = COALESCE(?, phone),
          phonePrefix = COALESCE(?, phonePrefix),
          passwordHash = COALESCE(?, passwordHash),
          pinHash = COALESCE(?, pinHash),
          role = COALESCE(?, role),
          twoFactorEnabled = COALESCE(?, twoFactorEnabled),
          twoFactorMethod = COALESCE(?, twoFactorMethod),
          twoFactorSecret = COALESCE(?, twoFactorSecret),
          locationId = ?,
          isActive = COALESCE(?, isActive),
          validated = COALESCE(?, validated),
          version = ?,
          updatedAt = ?,
          deletedAt = COALESCE(?, deletedAt)
        WHERE id = ?
      `,
        [
          input.name ?? null,
          input.lastName ?? null,
          normalizeEmail(input.email) ?? null,
          input.phone?.trim() ?? null,
          input.phonePrefix?.trim() || null,
          input.passwordHash ?? null,
          input.pinHash ?? null,
          input.role ?? null,
          input.twoFactorEnabled !== undefined ? toDbBool(input.twoFactorEnabled) : null,
          input.twoFactorMethod ?? null,
          input.twoFactorSecret ?? null,
          locationId,
          input.isActive !== undefined ? toDbBool(input.isActive) : null,
          input.validated !== undefined ? toDbBool(input.validated) : null,
          version,
          updatedAt,
          input.deletedAt ?? null,
          input.id
        ]
      )
      const u = db.get(`SELECT * FROM "user" WHERE id = ? LIMIT 1`, [input.id])
      addToOutbox('user', 'UPDATE', toSyncPayload(u))
      return u
    })()
    return updated
  }

  upsert(user) {
    const n = this.normalizeUser(user)

    return db.run(
      `
      INSERT INTO "user" (
        id, name, lastName, email, phone, phonePrefix,
        passwordHash, pinHash, rfidCode, role,
        twoFactorEnabled, twoFactorMethod, twoFactorSecret,
        businessId, locationId,
        isActive, validated,
        version, deviceId, deletedAt, createdAt, updatedAt
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name             = excluded.name,
        lastName         = excluded.lastName,
        email            = excluded.email,
        phone            = excluded.phone,
        phonePrefix      = excluded.phonePrefix,
        passwordHash     = excluded.passwordHash,
        pinHash          = excluded.pinHash,
        role             = excluded.role,
        twoFactorEnabled = excluded.twoFactorEnabled,
        twoFactorMethod  = excluded.twoFactorMethod,
        twoFactorSecret  = excluded.twoFactorSecret,
        businessId       = excluded.businessId,
        locationId       = excluded.locationId,
        isActive         = excluded.isActive,
        validated        = excluded.validated,
        version          = excluded.version,
        deviceId         = excluded.deviceId,
        deletedAt        = excluded.deletedAt,
        updatedAt        = excluded.updatedAt
    `,
      [
        n.id,
        n.name,
        n.lastName,
        n.email,
        n.phone,
        n.phonePrefix,
        n.passwordHash,
        n.pinHash,
        n.rfidCode,
        n.role,
        n.twoFactorEnabled,
        n.twoFactorMethod,
        n.twoFactorSecret,
        n.businessId,
        n.locationId,
        n.isActive,
        n.validated,
        n.version,
        n.deviceId,
        n.deletedAt,
        n.createdAt,
        n.updatedAt
      ]
    )
  }

  bulkUpsert(list = []) {
    if (!list.length) return

    const stmt = db.prepare(`
      INSERT INTO "user" (
        id, name, lastName, email, phone, phonePrefix,
        passwordHash, pinHash, rfidCode, role,
        twoFactorEnabled, twoFactorMethod, twoFactorSecret,
        businessId, locationId,
        isActive, validated,
        version, deviceId, deletedAt, createdAt, updatedAt
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name             = excluded.name,
        lastName         = excluded.lastName,
        email            = excluded.email,
        phone            = excluded.phone,
        phonePrefix      = excluded.phonePrefix,
        passwordHash     = excluded.passwordHash,
        pinHash          = excluded.pinHash,
        role             = excluded.role,
        twoFactorEnabled = excluded.twoFactorEnabled,
        twoFactorMethod  = excluded.twoFactorMethod,
        twoFactorSecret  = excluded.twoFactorSecret,
        businessId       = excluded.businessId,
        locationId       = excluded.locationId,
        isActive         = excluded.isActive,
        validated        = excluded.validated,
        version          = excluded.version,
        deviceId         = excluded.deviceId,
        deletedAt        = excluded.deletedAt,
        updatedAt        = excluded.updatedAt
    `)

    const tx = db.transaction((users) => {
      for (const user of users) {
        const n = this.normalizeUser(user)
        stmt.run([
          n.id,
          n.name,
          n.lastName,
          n.email,
          n.phone,
          n.phonePrefix,
          n.passwordHash,
          n.pinHash,
          n.rfidCode,
          n.role,
          n.twoFactorEnabled,
          n.twoFactorMethod,
          n.twoFactorSecret,
          n.businessId,
          n.locationId,
          n.isActive,
          n.validated,
          n.version,
          n.deviceId,
          n.deletedAt,
          n.createdAt,
          n.updatedAt
        ])
      }
    })

    return tx(list)
  }

  async softDeleteLocal({ id, actingUserId }) {
    if (!id) throw new Error('User ID required')
    if (!actingUserId) throw new Error('notAuthorizedToDelete')

    const actor = await this.getById(actingUserId)
    if (!actor || actor.deletedAt || !DELETE_ROLES.includes(actor.role)) {
      throw new Error('notAuthorizedToDelete')
    }
    if (actingUserId === id) throw new Error('cannotDeleteSelf')

    const existing = await this.getById(id)
    if (!existing || existing.deletedAt) throw new Error('User not found')

    // ADMIN can only delete roles below ADMIN; SUPER_ADMIN can delete anyone.
    if (actor.role !== 'SUPER_ADMIN' && DELETE_ROLES.includes(existing.role)) {
      throw new Error('cannotDeleteAdmin')
    }

    // ADMIN is scoped to their own business; SUPER_ADMIN is not.
    if (actor.role !== 'SUPER_ADMIN' && !this.sameBusiness(actor, existing)) {
      throw new Error('notAuthorizedToDelete')
    }

    const timestamp = now()
    const deleted = db.transaction(() => {
      db.run(
        `UPDATE "user" SET deletedAt = ?, isActive = 0, version = ?, updatedAt = ? WHERE id = ?`,
        [timestamp, nextVersion(existing.version), timestamp, id]
      )
      const u = db.get(`SELECT * FROM "user" WHERE id = ? LIMIT 1`, [id])
      addToOutbox('user', 'DELETE', toSyncPayload(u))
      return u
    })()
    return deleted
  }

  /** The person an administrator turns on or off, or restores: never themselves. */
  async getManaged(id, actingUserId) {
    const target = await this.getById(id)
    if (!target) throw new Error('User not found')
    if (!actingUserId || actingUserId === id) throw new Error('notAuthorizedToEdit')
    await this.assertCanEditUser(actingUserId, target)
    return target
  }

  /** Undoes a deletion: they can sign in again, with the PIN they had. */
  async restoreLocal({ id, actingUserId }) {
    const existing = await this.getManaged(id, actingUserId)
    if (!existing.deletedAt) return existing

    return db.transaction(() => {
      db.run(
        `UPDATE "user" SET deletedAt = NULL, isActive = 1, version = ?, updatedAt = ? WHERE id = ?`,
        [nextVersion(existing.version), now(), id]
      )
      const restored = db.get(`SELECT * FROM "user" WHERE id = ? LIMIT 1`, [id])
      addToOutbox('user', 'UPDATE', toSyncPayload(restored))
      return restored
    })()
  }

  async toggleLocal({ id, enabled, actingUserId }) {
    const existing = await this.getManaged(id, actingUserId)

    const toggled = db.transaction(() => {
      db.run(`UPDATE "user" SET isActive = ?, version = ?, updatedAt = ? WHERE id = ?`, [
        enabled ? 1 : 0,
        nextVersion(existing.version),
        now(),
        id
      ])
      const t = db.get(`SELECT * FROM "user" WHERE id = ? LIMIT 1`, [id])
      addToOutbox('user', 'UPDATE', toSyncPayload(t))
      return t
    })()
    return toggled
  }

  getUpdatedSince(since) {
    return db.all(`SELECT * FROM "user" WHERE updatedAt > ? ORDER BY updatedAt ASC`, [since])
  }

  // ─── RFID ────────────────────────────────────────────────────────────────────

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
  }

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
  }

  async getByRfid(rfidCode) {
    if (!rfidCode) return null
    return db.get(
      `SELECT * FROM "user" WHERE rfidCode = ? AND isActive = 1 AND deletedAt IS NULL LIMIT 1`,
      [rfidCode.trim()]
    )
  }

  async validateRfid(rfidCode) {
    if (!rfidCode) throw new Error('RFID_REQUIRED')
    const user = await this.getByRfid(rfidCode)
    if (!user) throw new Error('INVALID_RFID')
    return user
  }

  hasRfids() {
    const row = db.get(
      `SELECT 1 FROM "user" WHERE rfidCode IS NOT NULL AND isActive = 1 AND deletedAt IS NULL LIMIT 1`
    )
    return !!row
  }
}
