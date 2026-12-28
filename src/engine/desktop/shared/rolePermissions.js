// COPY of mmPosApp/src/shared/rolePermissions.js (npm run engine). Do not edit here.
/**
 * What each role may do on a till, and which of it the business turned on or off (Business.rolePermissions).
 *
 * mmPosWeb has a copy (src/app/user/rolePermissions.js) and mmposMobile gets one with `npm run engine`. The server
 * checks the same names before saving them (mmPosBackend src/app/business/rolePermissions.js).
 *
 * Administrators may do everything. Kitchen staff and accountants do not use a till, so they are not here.
 */
export const PERMISSION_ROLES = ['MANAGER', 'CASHIER', 'WAITER']

/** Every permission and the roles that have it until the business says otherwise. */
const DEFAULTS = {
  sell: ['MANAGER', 'CASHIER', 'WAITER'],
  charge: ['MANAGER', 'CASHIER', 'WAITER'],
  discount: ['MANAGER'],
  cancelOrder: ['MANAGER'],
  editBilled: ['MANAGER'],
  shift: ['MANAGER', 'CASHIER', 'WAITER'],
  expenses: ['MANAGER', 'CASHIER', 'WAITER'],
  receiveStock: ['MANAGER', 'CASHIER'],
  adjustStock: ['MANAGER'],
  setup: ['MANAGER']
}

export const PERMISSIONS = Object.keys(DEFAULTS)

export const PERMISSION_GROUPS = [
  { id: 'sales', permissions: ['sell', 'charge', 'discount', 'cancelOrder', 'editBilled'] },
  { id: 'drawer', permissions: ['shift', 'expenses'] },
  { id: 'stock', permissions: ['receiveStock', 'adjustStock'] },
  { id: 'device', permissions: ['setup'] }
]

/** These happen inside a sale: without `sell` there is nowhere to do them. */
const NEEDS_SELL = ['charge', 'discount', 'cancelOrder', 'editBilled']
export const needsSell = (permission) => NEEDS_SELL.includes(permission)

const ADMIN_ROLES = ['ADMIN', 'SUPER_ADMIN']

/** What the business changed: `{ CASHIER: { discount: true } }`. Anything unreadable counts as nothing changed. */
function changesOf(stored) {
  try {
    const value = typeof stored === 'string' ? JSON.parse(stored) : stored
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {}
  } catch {
    return {}
  }
}

const isOn = (role, permission, changes) => {
  const changed = changes[role]?.[permission]
  return typeof changed === 'boolean' ? changed : DEFAULTS[permission].includes(role)
}

/** Is the switch of this role on? What the settings screen shows. */
export const isPermissionOn = (role, permission, stored) =>
  isOn(role, permission, changesOf(stored))

/** May someone with this role do it? */
export function roleMay(role, permission, stored) {
  if (ADMIN_ROLES.includes(role)) return true
  if (!PERMISSION_ROLES.includes(role) || !PERMISSIONS.includes(permission)) return false
  const changes = changesOf(stored)
  return isOn(role, permission, changes) && (!needsSell(permission) || isOn(role, 'sell', changes))
}

export const permissionsOf = (role, stored) =>
  PERMISSIONS.filter((permission) => roleMay(role, permission, stored))

/** The value to save after moving one switch: only what differs from the defaults, or null when nothing does. */
export function withPermission(stored, role, permission, on) {
  const changes = changesOf(stored)
  const next = {}
  for (const r of PERMISSION_ROLES) {
    for (const p of PERMISSIONS) {
      const value = r === role && p === permission ? on : isOn(r, p, changes)
      if (value !== DEFAULTS[p].includes(r)) (next[r] ??= {})[p] = value
    }
  }
  return Object.keys(next).length ? JSON.stringify(next) : null
}
