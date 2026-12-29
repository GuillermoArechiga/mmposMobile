import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { usePathname } from 'expo-router'
import { Cloud, KeyRound, Lock } from 'lucide-react-native'
import { useKeepAwake } from 'expo-keep-awake'
import { useTranslation } from 'react-i18next'
import { useFormatSettings } from '@/shared/format/formatSettings'
import { useStaffSession } from '@/shared/lan/staffSession'
import { Button } from '@/shared/ui/Button'
import { AuthShell } from '@/features/auth/components/AuthShell'
import { LoginPage } from '@/features/auth/pages/LoginPage'
import { useAuthStore } from '@/features/auth/store/useAuthStore'
import { useLocationStore } from '@/features/location/store/useLocationStore'
import { posKind } from '@/features/pos/domain/menu'
import { useIdleLock } from '@/features/pos/hooks/useIdleLock'
import { LockScreen } from '@/features/pos/pages/LockScreen'
import { posService } from '@/features/pos/services/posService'
import { usePosSession } from '@/features/pos/store/usePosSession'
import { ShellFrameProvider, type ShellFrame } from '@/features/shell/shellFrame'
import { DeliveryNotice } from '../components/DeliveryNotice'
import { DeliverySheet } from '../components/DeliverySheet'
import { MainBarActions } from '../components/MainBarActions'
import { MainNotice } from '../components/MainNotice'
import { RecoverPin } from '../components/RecoverPin'
import type { ClaimedMain } from '../domain/mainClaim'
import { isAdmin, mainMenuFor } from '../domain/mainMenu'
import { useCustomerScreen } from '../hooks/useCustomerScreen'
import { useDeliveryOrders, type DeliveryOrders } from '../hooks/useDeliveryOrders'
import { MainProvider } from '../hooks/useMain'
import { mainEngine } from '../services/mainEngine'
import { useMainDataStore } from '../store/useMainDataStore'

/** One sale changes several things in a row: the screens read them once. */
const SETTLE_MS = 100
/** The selling screens use the whole width, as on the desktop: there the menu is a drawer on any device. */
const WIDE_ROUTES = ['/main/sell', '/main/receive']

/**
 * The main with its data ready: a staff PIN, then its pages (`children`) with this device's own database behind them.
 * `onDevice` opens, without a PIN, what this device holds and whether the server has it.
 */
export function MainUnlocked({ claimed, onDevice, children }: { claimed: ClaimedMain; onDevice: () => void; children: ReactNode }) {
  const { t, i18n } = useTranslation('mainPos')
  const staff = useStaffSession((s) => s.user)
  const bump = usePosSession((s) => s.bump)
  const setContext = usePosSession((s) => s.setContext)
  const data = useMainDataStore((s) => s.data)
  const delivery = useDeliveryOrders()
  const [recovering, setRecovering] = useState(false)
  const signedOut = useAuthStore((s) => s.status === 'signedOut')
  const businessName = data?.businessName ?? claimed.locationName
  const currency = data?.currency
  useKeepAwake()
  useCustomerScreen({
    businessName,
    currency: currency ?? 'MXN',
    locale: i18n.language
  })

  useEffect(() => {
    useFormatSettings.getState().setCurrency(currency)
    setContext({
      kind: posKind(claimed.posType),
      locationId: claimed.locationId,
      businessName,
      mainName: claimed.locationName,
      isMain: true
    })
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
    if (recovering && signedOut) return <LoginPage onBack={() => setRecovering(false)} />
    return (
      <LockScreen
        title={businessName}
        subtitle={claimed.locationName}
        footer={
          <>
            <DeliveryNotice delivery={delivery} />
            <Button variant="ghost" block={false} icon={KeyRound} label={t('pins.forgotOrLogout')} onPress={() => setRecovering(true)} />
            {recovering ? <RecoverPin onClose={() => setRecovering(false)} /> : null}
            <Button variant="ghost" block={false} icon={Cloud} label={t('thisDevice')} onPress={onDevice} />
          </>
        }
      />
    )
  }

  return (
    <MainProvider value={claimed}>
      <Unlocked claimed={claimed} businessName={businessName} delivery={delivery}>
        {children}
      </Unlocked>
    </MainProvider>
  )
}

function Unlocked({ claimed, businessName, delivery, children }: { claimed: ClaimedMain; businessName: string; delivery: DeliveryOrders; children: ReactNode }) {
  const { t } = useTranslation('mainAdmin')
  const staff = useStaffSession((s) => s.user)
  const pathname = usePathname()
  const [deliveryOpen, setDeliveryOpen] = useState(false)
  const touches = useIdleLock(mainEngine.staffIdleMs, mainEngine.keepStaffSession)
  useOwnLocation(claimed.locationId, isAdmin(staff))
  const drawer = WIDE_ROUTES.includes(pathname)

  const frame = useMemo<ShellFrame>(
    () => ({
      sections: mainMenuFor(staff),
      place: claimed.locationName,
      barTitle: businessName,
      drawer,
      person: {
        name: [staff?.name, staff?.lastName].filter(Boolean).join(' '),
        role: staff?.role ?? ''
      },
      leave: {
        label: t('home.lockTerminal'),
        icon: Lock,
        onPress: () => posService.lock('user')
      },
      actions: <MainBarActions delivery={delivery} onDelivery={() => setDeliveryOpen(true)} />,
      notice: <MainNotice delivery={delivery} onDelivery={() => setDeliveryOpen(true)} />
    }),
    [staff, claimed.locationName, businessName, drawer, delivery, t]
  )

  return (
    <ShellFrameProvider value={frame}>
      <View style={styles.fill} {...touches}>
        {children}
      </View>
      <DeliverySheet visible={deliveryOpen} onClose={() => setDeliveryOpen(false)} delivery={delivery} />
    </ShellFrameProvider>
  )
}

/** The admin pages act on the chosen location: here, always this device's own. Signing out empties the store. */
function useOwnLocation(locationId: string, admin: boolean) {
  const loaded = useLocationStore((s) => s.loaded)
  const selectedId = useLocationStore((s) => s.selectedLocationId)
  const fetchLocations = useLocationStore((s) => s.fetchLocations)
  const select = useLocationStore((s) => s.setSelectedLocationId)
  useEffect(() => {
    if (admin && !loaded) void fetchLocations()
  }, [admin, loaded, fetchLocations])
  useEffect(() => {
    if (selectedId !== locationId) select(locationId)
  }, [selectedId, locationId, select])
}

const styles = StyleSheet.create({ fill: { flex: 1 } })
