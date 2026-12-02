// Port of mmPosWeb app/user/components/{UserAdd,UserEdit,UserList}.jsx rules.

export const BASE_ROLES = ['MANAGER', 'CASHIER', 'WAITER', 'ACCOUNTER', 'CHEF', 'KITCHEN_HELPER'] as const
const SUPER_ADMIN_ROLES = ['ADMIN', ...BASE_ROLES] as const

/** Roles the signed-in user may assign: only the platform's super admin can create admins. */
export const assignableRoles = (currentRole: string | null | undefined): readonly string[] => (currentRole === 'SUPER_ADMIN' ? SUPER_ADMIN_ROLES : BASE_ROLES)

export const canRestore = (role: string | null | undefined): boolean => role === 'ADMIN' || role === 'SUPER_ADMIN'

/** Admins delete (soft) and turn users on/off, but never their own account: that would lock them out. */
export const canManage = (me: { id: string; role: string } | null | undefined, target: { id: string }): boolean => canRestore(me?.role) && me?.id !== target.id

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

/** Errors are `user` i18n keys. Someone must be reachable: an email or a phone number. */
export function validateUserForm(v: UserFormValues): Partial<Record<'name' | 'email', string>> {
  const errors: Partial<Record<'name' | 'email', string>> = {}
  if (!v.name.trim()) errors.name = 'errors.nameRequired'
  if (!v.email.trim() && !v.phone.trim()) errors.email = 'errors.contactRequired'
  else if (v.email.trim() && !/^\S+@\S+\.\S+$/.test(v.email.trim())) errors.email = 'errors.emailInvalid'
  return errors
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
