import { LinkGate } from '@/features/link/components/LinkGate'
import { HANDHELD_MIN_API_VERSION } from '@/shared/lan/pairing'
import { useMainLive } from '@/shared/lan/useMainLive'
import { usePosSession } from '../store/usePosSession'
import { StaffGate } from './StaffGate'
import { UnlockedPos } from './UnlockedPos'

/**
 * The handheld (mobile POS, D19): local only. Linked to a main → its context → a staff PIN → an open shift → the
 * restaurant or retail POS, chosen by the main's POS type. Nothing is stored on the phone but the link.
 */
export function HandheldApp() {
  return (
    <LinkGate minApiVersion={HANDHELD_MIN_API_VERSION} wants="handheld">
      <StaffGate>{(locationId) => <LinkedPos locationId={locationId} />}</StaffGate>
    </LinkGate>
  )
}

function LinkedPos({ locationId }: { locationId: string }) {
  const bump = usePosSession((s) => s.bump)
  const liveDown = usePosSession((s) => s.liveDown)
  const setLiveDown = usePosSession((s) => s.setLiveDown)
  useMainLive(bump, setLiveDown)
  return <UnlockedPos locationId={locationId} offline={liveDown} />
}
