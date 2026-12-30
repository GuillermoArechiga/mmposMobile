// COPY of mmPosApp/src/main/db/services/permission.service.js (npm run engine). Do not edit here.
import { db } from '../../../../platform/database.js'
import { permissionsOf, roleMay as mayWith } from '../../../shared/rolePermissions.js'

/** What this till's business changed (see shared/rolePermissions.js). */
const stored = () =>
  db.get(`SELECT * FROM business WHERE deletedAt IS NULL ORDER BY updatedAt DESC LIMIT 1`)
    ?.rolePermissions ?? null

const ADMIN_ROLES = ['ADMIN', 'SUPER_ADMIN']

export const roleMay = (role, permission) =>
  ADMIN_ROLES.includes(role) || mayWith(role, permission, stored())

export const permissionsFor = (role) => permissionsOf(role, stored())

const roleOf = (userId) =>
  userId
    ? db.get(`SELECT role FROM "user" WHERE id = ? AND deletedAt IS NULL AND isActive = 1`, [
        userId
      ])?.role
    : null

/**
 * Throws PERMISSION_OFF unless this person may do one of `permissions`. Their role is read here: the one a screen
 * sends only counts for someone this till does not know. A call that names nobody passes: tills linked with an
 * older version do not say who closes a shift.
 */
export function assertMay({ userId, userRole } = {}, ...permissions) {
  if (!userId && !userRole) return
  const role = roleOf(userId) ?? userRole
  if (!permissions.some((permission) => roleMay(role, permission)))
    throw new Error('PERMISSION_OFF')
}

/** Throws ADMIN_REQUIRED unless this person is an administrator of this till. */
export function assertAdmin(userId) {
  if (!ADMIN_ROLES.includes(roleOf(userId))) throw new Error('ADMIN_REQUIRED')
}
