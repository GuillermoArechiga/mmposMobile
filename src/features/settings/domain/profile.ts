/** "AL" for Ana López; falls back to the email's first letter, then "?". */
export function initialsOf(user: { name?: string | null; lastName?: string | null; email?: string | null } | null | undefined): string {
  const letters = `${user?.name?.[0] ?? ''}${user?.lastName?.[0] ?? ''}` || user?.email?.[0] || '?'
  return letters.toUpperCase()
}
