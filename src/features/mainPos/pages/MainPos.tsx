import { useEffect, useState } from 'react'
import { Cloud, Wallet } from 'lucide-react-native'
import { useKeepAwake } from 'expo-keep-awake'
import { useTranslation } from 'react-i18next'
import { useFormatSettings } from '@/shared/format/formatSettings'
import { staffMay } from '@/shared/lan/staffPermissions'
import { useStaffSession } from '@/shared/lan/staffSession'
import { Button } from '@/shared/ui/Button'
import { IconButton } from '@/shared/ui/IconButton'
import { AuthShell } from '@/features/auth/components/AuthShell'
import { useAuthStore } from '@/features/auth/store/useAuthStore'
import { posKind } from '@/features/pos/domain/menu'
import { LockScreen } from '@/features/pos/pages/LockScreen'
import { UnlockedPos } from '@/features/pos/pages/UnlockedPos'
import { usePosSession } from '@/features/pos/store/usePosSession'
import { DeliveryNotice } from '../components/DeliveryNotice'
import { DeliverySheet } from '../components/DeliverySheet'
import { PrintNotice } from '../components/PrintNotice'
import { ShiftSheet } from '../components/ShiftSheet'
import { CLOUD_TONE, cloudState } from '../domain/cloudState'
import type { ClaimedMain } from '../domain/mainClaim'
import { useCustomerScreen } from '../hooks/useCustomerScreen'
import { useDeliveryOrders } from '../hooks/useDeliveryOrders'
import { mainEngine } from '../services/mainEngine'
import { useMainDataStore } from '../store/useMainDataStore'

/** One sale changes several things in a row: the screens read them once. */
const SETTLE_MS = 100

/**
 * Selling on the main itself: the linked phone's screens over this device's own database. A staff PIN, then the shift,
 * then the store or restaurant. `onDevice` opens what this device holds and whether the server has it.
 */
export function MainPos({ claimed, onDevice }: { claimed: ClaimedMain; onDevice: () => void }) {
  const { t, i18n } = useTranslation('mainPos')
  const signedOut = useAuthStore((s) => s.status === 'signedOut')
  const staff = useStaffSession((s) => s.user)
  const bump = usePosSession((s) => s.bump)
  const setContext = usePosSession((s) => s.setContext)
  const { data, problem, lastSyncAt } = useMainDataStore()
  const [shiftOpen, setShiftOpen] = useState(false)
  const [deliveryOpen, setDeliveryOpen] = useState(false)
  const delivery = useDeliveryOrders()
  const businessName = data?.businessName ?? claimed.locationName
  const currency = data?.currency
  useKeepAwake()
  useCustomerScreen({ businessName, currency: currency ?? 'MXN', locale: i18n.language })

  useEffect(() => {
    useFormatSettings.getState().setCurrency(currency)
    setContext({ kind: posKind(claimed.posType), locationId: claimed.locationId, businessName, mainName: claimed.locationName, isMain: true })
  }, [businessName, currency, claimed, setContext])

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null
    const stop = mainEngine.onChange(() => {
      if (timer) clearTimeout(timer)
      timer = setTimeout(bump, SETTLE_MS)
    })
    return () => {
      stop()
      if (timer) clearTimeout(timer)
    }
  }, [bump])

  // The sync keeps running behind this: a renewal opens the till again, and unsent sales go once the server takes them.
  if (data?.subscriptionEnded) {
    return (
      <AuthShell title={t(`ended.${data.subscriptionEnded}Title`)} subtitle={t('ended.body')}>
        <Button label={t('thisDevice')} icon={Cloud} onPress={onDevice} />
      </AuthShell>
    )
  }

  if (!staff) {
    return (
      <LockScreen
        title={businessName}
        subtitle={claimed.locationName}
        footer={
          <>
            <DeliveryNotice delivery={delivery} />
            <Button variant="ghost" block={false} icon={Cloud} label={t('thisDevice')} onPress={onDevice} />
          </>
        }
      />
    )
  }

  const seesShift = (['sell', 'shift', 'expenses'] as const).some((permission) => staffMay(staff, permission))
  const cloud = cloudState({ signedOut, problem, blocked: data?.blocked ?? 0, lastSyncAt })
  return (
    <>
      <UnlockedPos
        locationId={claimed.locationId}
        idleMs={mainEngine.staffIdleMs}
        offline={problem === 'offline' && !signedOut ? t('offlinePending', { count: data?.pending ?? 0 }) : undefined}
        notice={
          <>
            <DeliveryNotice delivery={delivery} onOpen={() => setDeliveryOpen(true)} />
            <PrintNotice />
          </>
        }
        actions={
          <>
            {seesShift ? <IconButton icon={Wallet} label={t('shift.title')} onPress={() => setShiftOpen(true)} /> : null}
            <IconButton icon={Cloud} tone={CLOUD_TONE[cloud]} label={`${t('thisDevice')}: ${t(`cloud.${cloud}`)}`} onPress={onDevice} />
          </>
        }
      />
      <ShiftSheet visible={shiftOpen} onClose={() => setShiftOpen(false)} />
      <DeliverySheet visible={deliveryOpen} onClose={() => setDeliveryOpen(false)} delivery={delivery} />
    </>
  )
}
