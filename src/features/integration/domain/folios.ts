export const LOW_FOLIOS = 20

/** `ok` also when the balance is unknown: no warning without a number behind it. */
export function folioLevel(remaining: number | null): 'ok' | 'low' | 'empty' {
  if (remaining === null || remaining > LOW_FOLIOS) return 'ok'
  return remaining > 0 ? 'low' : 'empty'
}
