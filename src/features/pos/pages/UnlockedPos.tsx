import type { ReactNode } from 'react'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { queryKey } from '@/shared/query/queryState'
import { ErrorState, LoadingState } from '@/shared/ui/StateViews'
import { StaffFrame } from '../components/StaffFrame'
import type { Shift } from '../schemas'
import { posService } from '../services/posService'
import { usePosSession } from '../store/usePosSession'
import { OpenShiftPage } from './OpenShiftPage'
import { RestaurantPos } from './RestaurantPos'
import { RetailPos } from './RetailPos'

type Props = {
  locationId: string
  offline?: boolean
  /** The top bar's own buttons, the idle time before it locks and what goes under the bar (StaffFrame). */
  actions?: ReactNode
  idleMs?: number
  notice?: ReactNode
}

/** With someone unlocked: an open shift, then the restaurant or retail POS, chosen by the main's POS type. */
export function UnlockedPos({ locationId, offline, actions, idleMs, notice }: Props) {
  const kind = usePosSession((s) => s.kind)
  const liveTick = usePosSession((s) => s.liveTick)
  const shift = useLiveQuery<Shift | null>({
    cacheKey: queryKey('lan', 'shift', { locationId, liveTick }),
    fetcher: async () => (await posService.activeShift(locationId)) ?? null
  })

  let content: ReactNode
  if (shift.status === 'loading' && !shift.data) content = <LoadingState />
  // A request that failed is not "no shift": offering to open one would start a second.
  else if (shift.status === 'error' && shift.error) content = <ErrorState error={shift.error} onRetry={() => void shift.refetch()} />
  else if (!shift.data) content = <OpenShiftPage locationId={locationId} onOpened={() => void shift.refetch()} />
  else content = kind === 'restaurant' ? <RestaurantPos shiftId={shift.data.id} /> : <RetailPos shiftId={shift.data.id} />

  return (
    <StaffFrame offline={offline} actions={actions} idleMs={idleMs} notice={notice}>
      {content}
    </StaffFrame>
  )
}
