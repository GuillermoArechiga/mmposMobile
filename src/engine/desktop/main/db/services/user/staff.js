// COPY of mmPosApp/src/main/db/services/user/staff.js (npm run engine). Do not edit here.
import { db } from '../../../../../platform/database.js'
import { now, toDbBool, nextVersion, addToOutbox } from '../serviceUtils.js'
import { toSyncPayload } from './userSync.js'
import { normalizeEmail, normalizeUser } from './userRows.js'
import { DELETE_ROLES, ROLE_HIERARCHY } from './roles.js'

/** The people of the business, as managed from this till. */
export const userStaff = {
  /** The business of this till. */
  ownBusinessId() {
    const business = db.get(
      `SELECT id FROM business WHERE deletedAt IS NULL ORDER BY updatedAt DESC LIMIT 1`
    )
    return business?.id ?? null
  },

  /** People added on a till used to be saved without a business: they belong to the till's. */
  sameBusiness(actor, target) {
    return !target.businessId || actor.businessId === target.businessId
  },

  async createLocal(input) {
    const timestamp = now()

    const user = normalizeUser({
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
  },

  canModifyTarget(actor, target) {
    if (actor.role === 'SUPER_ADMIN') return true
    return (
      actor.role === 'ADMIN' &&
      this.sameBusiness(actor, target) &&
      ROLE_HIERARCHY[target.role] < ROLE_HIERARCHY.ADMIN
    )
  },

  // actingUserId is only supplied by the renderer's Users edit screen. Internal
  // callers (setPin, setRfid, sync pull-down, etc.) omit it and are trusted.
  async assertCanEditUser(actingUserId, target) {
    if (!actingUserId || actingUserId === target.id) return

    const actor = await this.getById(actingUserId)
    if (!actor || actor.deletedAt || !this.canModifyTarget(actor, target)) {
      throw new Error('notAuthorizedToEdit')
    }
  },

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
  },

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
  },

  /** The person an administrator turns on or off, or restores: never themselves. */
  async getManaged(id, actingUserId) {
    const target = await this.getById(id)
    if (!target) throw new Error('User not found')
    if (!actingUserId || actingUserId === id) throw new Error('notAuthorizedToEdit')
    await this.assertCanEditUser(actingUserId, target)
    return target
  },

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
  },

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
}
