export type DeletionRefusal = 'wrongPassword' | 'lastAdmin' | 'failed'

/** The server's code, as one of the messages the screen knows how to say. */
export function deletionRefusal(code: string): DeletionRefusal {
  if (code === 'INVALID_PASSWORD') return 'wrongPassword'
  if (code === 'LAST_ADMIN') return 'lastAdmin'
  return 'failed'
}

/** The platform's own administrator account is not deleted from a phone. */
export const canDeleteOwnAccount = (role: string | null | undefined): boolean => Boolean(role) && role !== 'SUPER_ADMIN'
