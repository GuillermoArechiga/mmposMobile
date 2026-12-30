import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { ArrowLeft, PackagePlus } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { staffMay, staffReceives } from '@/shared/lan/staffPermissions'
import { useStaffSession } from '@/shared/lan/staffSession'
import { IconButton } from '@/shared/ui/IconButton'
import { DeviceOptions } from '@/features/link/components/DeviceOptions'
import { MainQuickInventory } from '@/features/inventory/components/MainQuickInventory'
import { MenuPhotosSwitch } from '../components/MenuPhotosSwitch'
import { StaffFrame } from '../components/StaffFrame'
import { SellContent } from './SellContent'

/**
 * A linked phone with someone unlocked: selling (SellContent). Goods that
 * arrive are registered from the top bar, with no shift needed; that is all there is for a role that does not sell.
 */
export function UnlockedPos({ locationId, offline }: { locationId: string; offline?: boolean }) {
  const { t } = useTranslation('inventory')
  const staff = useStaffSession((s) => s.user)
  const sells = staffMay(staff, 'sell')
  const receives = staffReceives(staff)
  const [receiving, setReceiving] = useState(false)
  const showStock = receives && (receiving || !sells)
  const buttons = (
    <>
      {receives && sells ? <IconButton icon={receiving ? ArrowLeft : PackagePlus} label={t(receiving ? 'receiveBack' : 'receiveTitle')} onPress={() => setReceiving(!receiving)} /> : null}
      <DeviceOptions extra={() => (sells ? <MenuPhotosSwitch /> : null)} />
    </>
  )
  return (
    <StaffFrame offline={offline} actions={buttons}>
      {/* The sale stays as it was behind the goods being received. */}
      {sells ? <View style={showStock ? styles.hidden : styles.fill}><SellContent locationId={locationId} /></View> : null}
      {showStock ? <MainQuickInventory locationId={locationId} /> : null}
    </StaffFrame>
  )
}

const styles = StyleSheet.create({ fill: { flex: 1 }, hidden: { display: 'none' } })
