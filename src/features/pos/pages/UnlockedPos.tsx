import { useState, type ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { ArrowLeft, PackagePlus } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { staffMay, staffReceives } from '@/shared/lan/staffPermissions'
import { useStaffSession } from '@/shared/lan/staffSession'
import { queryKey } from '@/shared/query/queryState'
import { ErrorState, LoadingState } from '@/shared/ui/StateViews'
import { IconButton } from '@/shared/ui/IconButton'
import { MainQuickInventory } from '@/features/inventory/components/MainQuickInventory'
import { MenuPhotosSwitch } from '../components/MenuPhotosSwitch'
import { StaffFrame, StaffOptions } from '../components/StaffFrame'
import type { Shift } from '../schemas'
import { posService } from '../services/posService'
import { usePosSession } from '../store/usePosSession'
import { OpenShiftPage } from './OpenShiftPage'
import { RestaurantPos } from './RestaurantPos'
import { RetailPos } from './RetailPos'

type Props = {
  locationId: string
  /** The connection is down: true for the linked main's, or the words to show. */
  offline?: boolean | string
  /** The top bar's own buttons, the idle time before it locks and what goes under the bar (StaffFrame). */
  actions?: ReactNode
  idleMs?: number
  notice?: ReactNode
}

/**
 * With someone unlocked: an open shift, then the restaurant or retail POS, chosen by the main's POS type. Goods that
 * arrive are registered from the top bar, with no shift needed; that is all there is for a role that does not sell.
 */
export function UnlockedPos({ locationId, offline, actions, idleMs, notice }: Props) {
  const { t } = useTranslation('inventory')
  const staff = useStaffSession((s) => s.user)
  const sells = staffMay(staff, 'sell')
  const receives = staffReceives(staff)
  const [receiving, setReceiving] = useState(false)
  const showStock = receives && (receiving || !sells)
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

  const buttons = (
    <>
      {receives && sells ? <IconButton icon={receiving ? ArrowLeft : PackagePlus} label={t(receiving ? 'receiveBack' : 'receiveTitle')} onPress={() => setReceiving(!receiving)} /> : null}
      {actions ?? <StaffOptions extra={() => (sells ? <MenuPhotosSwitch /> : null)} />}
    </>
  )
  return (
    <StaffFrame offline={offline} actions={buttons} idleMs={idleMs} notice={notice}>
      {/* The sale stays as it was behind the goods being received. */}
      {sells ? <View style={showStock ? styles.hidden : styles.fill}>{content}</View> : null}
      {showStock ? <MainQuickInventory locationId={locationId} /> : null}
    </StaffFrame>
  )
}

const styles = StyleSheet.create({ fill: { flex: 1 }, hidden: { display: 'none' } })
