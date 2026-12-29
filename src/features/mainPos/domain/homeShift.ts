const DAY_MS = 86_400_000
const LICENCE_WARNING_DAYS = 14

/** none: no open shift. stale: open past a day, almost always a forgotten one. */
export type HomeShift =
  | { state: 'none' }
  | {
      state: 'open' | 'stale'
      days: number
      elapsed: number
      openedAt: string | null
    }

/** What the dashboard says about the shift (the desktop's describeShift). */
export function describeShift(shift: { openedAt?: string | null } | null, now: number): HomeShift {
  if (!shift) return { state: 'none' }
  const openedAt = shift.openedAt ?? null
  const elapsed = openedAt ? Math.max(0, now - Date.parse(openedAt)) : 0
  return {
    state: elapsed > DAY_MS ? 'stale' : 'open',
    days: Math.floor(elapsed / DAY_MS),
    elapsed,
    openedAt
  }
}

/** How long, as the parts of mainAdmin:home.duration.<unit>. */
export function durationParts(ms: number): {
  unit: 'days' | 'hours' | 'minutes'
  d: number
  h: number
  m: number
} {
  const minutes = Math.max(0, Math.floor(ms / 60_000))
  const d = Math.floor(minutes / 1440)
  const h = Math.floor((minutes % 1440) / 60)
  return {
    unit: d > 0 ? 'days' : h > 0 ? 'hours' : 'minutes',
    d,
    h,
    m: minutes % 60
  }
}

export const greetingFor = (hour: number): 'goodMorning' | 'goodAfternoon' | 'goodEvening' => (hour < 12 ? 'goodMorning' : hour < 17 ? 'goodAfternoon' : 'goodEvening')

/** The licence's days left when it is about to expire; null while there is nothing to say. */
export function licenceDaysLeft(expiresAt: string | null | undefined, now: number): number | null {
  if (!expiresAt) return null
  const days = Math.ceil((Date.parse(expiresAt) - now) / DAY_MS)
  return days >= 0 && days <= LICENCE_WARNING_DAYS ? days : null
}
