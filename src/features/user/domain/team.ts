import type { Tone } from '../../../shared/ui/tone.ts'

/**
 * Roles a phone may assign. Only admins hold login credentials (email + password); every
 * other role, Manager included, is PIN-only staff at cashier level. So ADMIN is never granted
 * from a phone. Same list the main enforces.
 */
export const ASSIGNABLE_ROLES = ['MANAGER', 'CASHIER', 'WAITER', 'ACCOUNTER'] as const
export type AssignableRole = (typeof ASSIGNABLE_ROLES)[number]

export const isAssignableRole = (role: string): role is AssignableRole =>
  (ASSIGNABLE_ROLES as readonly string[]).includes(role)

const PRIVILEGED = ['ADMIN', 'SUPER_ADMIN']

/**
 * What the phone offers for a team member. The main enforces the same limits;
 * this only keeps buttons from being shown that would be refused.
 */
export function memberPermissions(member: { id: string; role: string }, selfId: string | null) {
  const isSelf = member.id === selfId
  // Admins hold the only credentials: they are managed on the main device or the web, not here.
  const editable = !isSelf && !PRIVILEGED.includes(member.role)
  return { isSelf, canEdit: editable, canChangePin: editable, canRemove: editable }
}

export const roleTone = (role: string): Tone => (PRIVILEGED.includes(role) ? 'info' : 'neutral')

/** PINs are exactly four digits (the POS's rule). */
export const isValidStaffPin = (pin: string): boolean => /^\d{4}$/.test(pin)
export const sanitizeStaffPin = (text: string): string => String(text ?? '').replace(/\D/g, '').slice(0, 4)

export const fullName = (member: { name: string; lastName: string }): string =>
  `${member.name} ${member.lastName}`.trim()
