import { useRouter } from 'expo-router'
import { Lock, RefreshCw, TabletSmartphone, Truck } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { useWindowClass } from '@/shared/layout/useWindowClass'
import { BarButton } from '@/shared/ui/BarButton'
import { useStaffSession } from '@/shared/lan/staffSession'
import { useAuthStore } from '@/features/auth/store/useAuthStore'
import { posService } from '@/features/pos/services/posService'
import { CLOUD_TONE, cloudState } from '../domain/cloudState'
import { mayOpen } from '../domain/mainMenu'
import type { DeliveryOrders } from '../hooks/useDeliveryOrders'
import { useConnectedDevices } from '../hooks/useConnectedDevices'
import { useMainDataStore } from '../store/useMainDataStore'

const upTo9 = (n: number) => (n > 9 ? '9+' : n > 0 ? String(n) : null)

/** The buttons of the desktop's top bar: syncing, linked devices, delivery orders and lock. */
export function MainBarActions({ delivery, onDelivery }: { delivery: DeliveryOrders; onDelivery: () => void }) {
  const { t } = useTranslation('mainPos')
  const router = useRouter()
  const { isCompact } = useWindowClass()
  const staff = useStaffSession((s) => s.user)
  const signedOut = useAuthStore((s) => s.status === 'signedOut')
  const { data, problem, lastSyncAt } = useMainDataStore()
  const devices = useConnectedDevices()
  const cloud = cloudState({
    signedOut,
    problem,
    blocked: data?.blocked ?? 0,
    lastSyncAt
  })
  const online = devices.total ? t('mainAdmin:menu.linked', { count: devices.online }) : t('mainAdmin:menu.linkedNone')
  return (
    <>
      <BarButton
        icon={RefreshCw}
        tone={cloud === 'ok' ? 'neutral' : CLOUD_TONE[cloud]}
        mark={cloud === 'attention' ? '!' : upTo9(data?.pending ?? 0)}
        label={`${t('thisDevice')}: ${t(`cloud.${cloud}`)}`}
        onPress={() => router.navigate('/main/device')}
      />
      {/* On a phone it is in the menu: the bar has no room for it. */}
      {!isCompact && mayOpen(staff, 'pairing') ? <BarButton icon={TabletSmartphone} mark={upTo9(devices.online)} label={online} onPress={() => router.navigate('/main/pairing')} /> : null}
      {delivery.orders.length ? <BarButton icon={Truck} tone="primary" mark={upTo9(delivery.orders.length)} label={t('deliveryPlatform:orders.title')} onPress={onDelivery} /> : null}
      <BarButton icon={Lock} label={t('mainAdmin:home.lockTerminal')} onPress={() => posService.lock('user')} />
    </>
  )
}
