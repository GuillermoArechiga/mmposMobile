import type { Tone } from '../../../shared/ui/tone.ts'

export type StatusFilter = 'all' | 'paid' | 'canceled' | 'open'
export const STATUS_FILTERS: readonly StatusFilter[] = ['all', 'paid', 'canceled', 'open']

const PAID = new Set(['PAID', 'COMPLETED'])
const OPEN = new Set(['PENDING', 'IN_PROGRESS', 'SERVED', 'BILLING'])

export function matchesFilter(status: string, filter: StatusFilter): boolean {
  switch (filter) {
    case 'all':
      return true
    case 'paid':
      return PAID.has(status)
    case 'canceled':
      return status === 'CANCELED'
    case 'open':
      return OPEN.has(status)
  }
}

export function statusTone(status: string): Tone {
  if (PAID.has(status)) return 'success'
  if (status === 'CANCELED') return 'error'
  if (OPEN.has(status)) return 'warning'
  return 'neutral'
}

/** i18n key for a status, falling back to the raw code so a new status never shows blank. */
export const KNOWN_STATUSES = ['PAID', 'COMPLETED', 'CANCELED', 'PENDING', 'IN_PROGRESS', 'SERVED', 'BILLING'] as const
export function statusLabelKey(status: string): string | null {
  return (KNOWN_STATUSES as readonly string[]).includes(status) ? `orders:status.${status}` : null
}

const SHORT_ID = 6
/** The id suffix people read out loud ("order 3F9A21"). */
export const shortOrderId = (id: string): string => id.replace(/-/g, '').slice(-SHORT_ID).toUpperCase()
