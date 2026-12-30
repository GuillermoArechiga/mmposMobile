// Port of mmPosWeb app/user/components/{UserAdd,UserEdit,UserList}.jsx rules.

export const BASE_ROLES = ['MANAGER', 'CASHIER', 'WAITER', 'ACCOUNTER', 'CHEF', 'KITCHEN_HELPER'] as const
const SUPER_ADMIN_ROLES = ['ADMIN', ...BASE_ROLES] as const

/** Roles the signed-in user may assign: only the platform's super admin can create admins. */
export const assignableRoles = (currentRole: string | null | undefined): readonly string[] => (currentRole === 'SUPER_ADMIN' ? SUPER_ADMIN_ROLES : BASE_ROLES)

/** An administrator's account: only the platform's super admin changes another one. */
export const isAdminRole = (role: string | null | undefined): boolean => role === 'ADMIN' || role === 'SUPER_ADMIN'

/** Admins delete (soft), restore and turn users on/off, but never their own account or another administrator's. */
export const canManage = (me: { id: string; role: string } | null | undefined, target: { id: string; role: string }): boolean =>
  isAdminRole(me?.role) && me?.id !== target.id && (me?.role === 'SUPER_ADMIN' || !isAdminRole(target.role))

/** Whose details, PIN and card may be changed: your own, or those of someone who is not an administrator. */
export const canEditPerson = (me: { id: string; role: string } | null | undefined, target: { id: string; role: string }): boolean => me?.id === target.id || canManage(me, target)

/** The roles to choose from for someone, or null when theirs is locked: your own, or another administrator's. */
export const rolesFor = (me: { id: string; role: string } | null | undefined, target: { id: string; role: string }): readonly string[] | null =>
  me?.id === target.id || (me?.role !== 'SUPER_ADMIN' && isAdminRole(target.role)) ? null : assignableRoles(me?.role)

export const fullName = (u: { name: string; lastName: string }): string => [u.name, u.lastName].filter(Boolean).join(' ')

export type UserFormValues = { name: string; lastName: string; email: string; phonePrefix: string; phone: string; role: string }

export const emptyUserForm = (role: string): UserFormValues => ({ name: '', lastName: '', email: '', phonePrefix: '+52', phone: '', role })

export const formFromUser = (u: { name: string; lastName: string; email: string | null; phonePrefix: string | null; phone: string | null; role: string }, isSelf: boolean): UserFormValues => ({
  name: u.name,
  lastName: u.lastName,
  email: u.email ?? '',
  phonePrefix: u.phonePrefix ?? '',
  phone: u.phone ?? '',
  // Another person's super admin role is shown as Manager (it cannot be assigned from here).
  role: !isSelf && u.role === 'SUPER_ADMIN' ? 'MANAGER' : u.role || 'CASHIER'
})

/** Errors are `user` i18n keys. Only administrators need a contact: they sign in with it. */
export function validateUserForm(v: UserFormValues): Partial<Record<'name' | 'email', string>> {
  const errors: Partial<Record<'name' | 'email', string>> = {}
  if (!v.name.trim()) errors.name = 'errors.nameRequired'
  if (isAdminRole(v.role) && !v.email.trim() && !v.phone.trim()) errors.email = 'errors.contactRequired'
  else if (v.email.trim() && !/^\S+@\S+\.\S+$/.test(v.email.trim())) errors.email = 'errors.emailInvalid'
  return errors
}

/** What can be typed in the PIN's field: up to 4 digits. */
export const cleanPin = (text: string): string => text.replace(/\D/g, '').slice(0, 4)
export const isPin = (pin: string): boolean => /^\d{4}$/.test(pin)

/** What unlocks a till: the location whose tills they use ('' = all of them) and a new PIN ('' = as it is). */
export type TillAccess = { locationId: string; pin: string }

/** What it adds to a create or an edit. An administrator belongs to every location, so theirs is never sent. */
export function toAccessInput({ locationId, pin }: TillAccess, role: string): Record<string, unknown> {
  return { ...(isAdminRole(role) ? null : { locationId: locationId || null }), ...(pin ? { pin } : null) }
}

const orNull = (text: string): string | null => text.trim() || null

export function toCreateInput(v: UserFormValues) {
  return { name: v.name.trim(), lastName: v.lastName.trim(), email: orNull(v.email), phone: orNull(v.phone), phonePrefix: v.phone.trim() ? orNull(v.phonePrefix) : null, role: v.role }
}

/**
 * What an edit sends: your own role and phone are never changed (the phone is how you sign in), and the business is
 * never moved from here.
 */
export function toUpdateInput(id: string, v: UserFormValues, isSelf: boolean): Record<string, unknown> {
  const input: Record<string, unknown> = { id, name: v.name.trim(), lastName: v.lastName.trim(), email: orNull(v.email) }
  if (!isSelf) Object.assign(input, { phone: orNull(v.phone), phonePrefix: orNull(v.phonePrefix), role: v.role })
  return input
}

/** The signed-in user always leads the list; everyone else keeps the server's order. */
export function meFirst<T extends { id: string }>(users: readonly T[], meId: string | null | undefined): T[] {
  const mine = users.filter((u) => u.id === meId)
  return mine.length ? [...mine, ...users.filter((u) => u.id !== meId)] : [...users]
}

/** Soft-deleted users live in the Deleted tab, never in the main list. */
export function usersFor<T extends { deletedAt: string | null }>(users: readonly T[], view: 'active' | 'deleted'): T[] {
  return users.filter((u) => (view === 'deleted' ? Boolean(u.deletedAt) : !u.deletedAt))
}
