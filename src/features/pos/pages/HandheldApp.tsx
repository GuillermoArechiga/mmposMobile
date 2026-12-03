import { LinkGate } from '@/features/link/components/LinkGate'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { HANDHELD_MIN_API_VERSION } from '@/shared/lan/pairing'
import { useMainLive } from '@/shared/lan/useMainLive'
import { queryKey } from '@/shared/query/queryState'
import { LoadingState } from '@/shared/ui/StateViews'
import { StaffFrame } from '../components/StaffFrame'
import type { Shift } from '../schemas'
import { posService } from '../services/posService'
import { usePosSession } from '../store/usePosSession'
import { OpenShiftPage } from './OpenShiftPage'
import { RestaurantPos } from './RestaurantPos'
import { RetailPos } from './RetailPos'
import { StaffGate } from './StaffGate'

/**
 * The handheld (mobile POS, D19): local only. Linked to a main → its context → a staff PIN → an open shift → the
 * restaurant or retail POS, chosen by the main's POS type. Nothing is stored on the phone but the link.
 */
export function HandheldApp() {
  return (
    <LinkGate minApiVersion={HANDHELD_MIN_API_VERSION} wants="handheld">
      <StaffGate>{(locationId) => <UnlockedPos locationId={locationId} />}</StaffGate>
    </LinkGate>
  )
}

function UnlockedPos({ locationId }: { locationId: string }) {
  const kind = usePosSession((s) => s.kind)
  const liveTick = usePosSession((s) => s.liveTick)
  const bump = usePosSession((s) => s.bump)
  const liveDown = usePosSession((s) => s.liveDown)
  const setLiveDown = usePosSession((s) => s.setLiveDown)
  const shift = useLiveQuery<Shift | null>({
    cacheKey: queryKey('lan', 'shift', { locationId, liveTick }),
    fetcher: async () => (await posService.activeShift(locationId)) ?? null
  })
  useMainLive(bump, setLiveDown)

  let content: React.ReactNode
  if (shift.status === 'loading' && !shift.data) content = <LoadingState />
  else if (!shift.data) content = <OpenShiftPage locationId={locationId} onOpened={() => void shift.refetch()} />
  else content = kind === 'restaurant' ? <RestaurantPos shiftId={shift.data.id} /> : <RetailPos shiftId={shift.data.id} />

  return <StaffFrame offline={liveDown}>{content}</StaffFrame>
}
