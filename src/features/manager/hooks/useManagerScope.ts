import { useBusinessStore } from '@/features/business/store/useBusinessStore'

/** What every manager query is scoped to: cache keys never mix locations. */
export function useManagerScope() {
  const locationId = useBusinessStore((s) => s.locationId)
  const ready = useBusinessStore((s) => s.status === 'ready')
  return { locationId, ready, scope: locationId ?? 'all' }
}
