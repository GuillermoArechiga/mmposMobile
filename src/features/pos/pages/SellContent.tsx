import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { queryKey } from '@/shared/query/queryState'
import { ErrorState, LoadingState } from '@/shared/ui/StateViews'
import type { Shift } from '../schemas'
import { posService } from '../services/posService'
import { usePosSession } from '../store/usePosSession'
import { OpenShiftPage } from './OpenShiftPage'
import { RestaurantPos, type OnBackChange } from './RestaurantPos'
import { RetailPos } from './RetailPos'

/** An open shift, then the restaurant or retail POS, chosen by the main's POS type. */
export function SellContent({ locationId, onBackChange, onTables }: { locationId: string; onTables?: () => void; /** The page's top bar goes back from an open table, instead of a button here. */ onBackChange?: OnBackChange }) {
  const kind = usePosSession((s) => s.kind)
  const liveTick = usePosSession((s) => s.liveTick)
  const shift = useLiveQuery<Shift | null>({
    cacheKey: queryKey('lan', 'shift', { locationId, liveTick }),
    fetcher: async () => (await posService.activeShift(locationId)) ?? null
  })

  if (shift.status === 'loading' && !shift.data) return <LoadingState />
  // A request that failed is not "no shift": offering to open one would start a second.
  if (shift.status === 'error' && shift.error) return <ErrorState error={shift.error} onRetry={() => void shift.refetch()} />
  if (!shift.data) return <OpenShiftPage locationId={locationId} onOpened={() => void shift.refetch()} />
  return kind === 'restaurant' ? <RestaurantPos shiftId={shift.data.id} onBackChange={onBackChange} onTables={onTables} /> : <RetailPos shiftId={shift.data.id} />
}
