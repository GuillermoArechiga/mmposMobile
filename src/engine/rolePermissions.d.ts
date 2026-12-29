/** Types for rolePermissions.js, which is plain JavaScript shared with the desktop. */
export type PermissionRole = 'MANAGER' | 'CASHIER' | 'WAITER'
export const PERMISSION_ROLES: readonly PermissionRole[]
export const PERMISSION_GROUPS: readonly {
  id: string
  permissions: readonly string[]
}[]
export function isPermissionOn(role: string, permission: string, stored: string | null): boolean
export function needsSell(permission: string): boolean
/** What to save after moving one switch: null when nothing differs from the defaults. */
export function withPermission(stored: string | null, role: string, permission: string, on: boolean): string | null
