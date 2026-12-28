import type { StaffUser } from './staffSession.ts'

/** The names the main uses (mmPosApp src/shared/rolePermissions.js). */
export type StaffPermission = 'sell' | 'charge' | 'discount' | 'cancelOrder' | 'editBilled' | 'shift' | 'expenses' | 'receiveStock' | 'adjustStock' | 'setup'

const MANAGERS = ['ADMIN', 'SUPER_ADMIN', 'MANAGER']
const OF_MANAGERS: readonly StaffPermission[] = ['discount', 'cancelOrder', 'editBilled', 'adjustStock', 'setup']

/** May whoever is unlocked do it? The main decides and checks again; an older one says nothing, so its fixed rules apply. */
export function staffMay(user: StaffUser | null, permission: StaffPermission): boolean {
  if (!user) return false
  if (user.permissions) return user.permissions.includes(permission)
  if (permission === 'receiveStock') return false
  return !OF_MANAGERS.includes(permission) || MANAGERS.includes(user.role)
}

/** Can stock be added from the sales screens? Older mains do not take it there. */
export const staffReceives = (user: StaffUser | null): boolean => Boolean(user?.permissions) && (staffMay(user, 'receiveStock') || staffMay(user, 'adjustStock'))
