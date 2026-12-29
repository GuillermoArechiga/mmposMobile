import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { usePathname, useRouter } from 'expo-router'
import { Cloud, KeyRound, LogOut } from 'lucide-react-native'
import { useKeepAwake } from 'expo-keep-awake'
import { useTranslation } from 'react-i18next'
import { useFormatSettings } from '@/shared/format/formatSettings'
import { useStaffSession } from '@/shared/lan/staffSession'
import { Button } from '@/shared/ui/Button'
import { AuthShell } from '@/features/auth/components/AuthShell'
import { LoginPage } from '@/features/auth/pages/LoginPage'
import { ForgotPasswordPage } from '@/features/auth/pages/ForgotPasswordPage'
import { useAuthStore } from '@/features/auth/store/useAuthStore'
import { useLocationStore } from '@/features/location/store/useLocationStore'
import { posKind } from '@/features/pos/domain/menu'
import { useIdleLock } from '@/features/pos/hooks/useIdleLock'
import { LockScreen } from '@/features/pos/pages/LockScreen'
import { usePosSession } from '@/features/pos/store/usePosSession'
import { ShellFrameProvider, type ShellFrame } from '@/features/shell/shellFrame'
import { DeliveryNotice } from '../components/DeliveryNotice'
import { DeliverySheet } from '../components/DeliverySheet'
import { MainBarActions } from '../components/MainBarActions'
import { MainNotice } from '../components/MainNotice'
import { LogoutSheet } from '../components/LogoutMain'
import { RecoverPin } from '../components/RecoverPin'
import type { ClaimedMain } from '../domain/mainClaim'
import { isAdmin, mainMenuFor, mayOpen } from '../domain/mainMenu'
import { useCustomerScreen } from '../hooks/useCustomerScreen'
import { useDeliveryOrders, type DeliveryOrders } from '../hooks/useDeliveryOrders'
import { MainProvider } from '../hooks/useMain'
import { mainEngine } from '../services/mainEngine'
import { useMainDataStore } from '../store/useMainDataStore'

/** One sale changes several things in a row: the screens read them once. */
const SETTLE_MS = 100
/** The selling screens use the whole width, as on the desktop: there the menu is a drawer on any device. */
const WIDE_ROUTES = ['/main/sell']

/**
 * The main with its data ready: a staff PIN, then its pages (`children`) with this device's own database behind them.
 * `onDevice` opens, once the licence has ended, what this device holds and whether the server has it.
 */
export function MainUnlocked({ claimed, onDevice, children }: { claimed: ClaimedMain; onDevice: () => void; children: ReactNode }) {
  const { t, i18n } = useTranslation('mainPos')
  const staff = useStaffSession((s) => s.user)
  const bump = usePosSession((s) => s.bump)
  const setContext = usePosSession((s) => s.setContext)
  const data = useMainDataStore((s) => s.data)
  const delivery = useDeliveryOrders()
  const [recovering, setRecovering] = useState(false)
  const [signingIn, setSigningIn] = useState(false)
  const [forgotPassword, setForgotPassword] = useState(false)
  const closeRecovery = () => {
    setRecovering(false)
    setSigningIn(false)
  }
  const account = useAuthStore((s) => s.user)
  const signOut = useAuthStore((s) => s.logout)
  /** "Enter the PIN and close the shift": its page opens for whoever unlocks next. */
  const [toShift, setToShift] = useState(false)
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
    if (forgotPassword) {
      return (
        <ForgotPasswordPage
          initial={{ mode: account?.email ? 'email' : 'phone', email: account?.email ?? '', prefix: account?.phonePrefix || '+52', phone: account?.phone ?? '' }}
          backLabel={t('common:back')}
          onDone={(changed) => {
            setForgotPassword(false)
            // The old session no longer works: in with the new password, and then the new PIN.
            if (changed) void signOut().then(() => setSigningIn(true))
          }}
        />
      )
    }
    // Signed in, it goes on where it was: choosing a new PIN.
    if (signingIn && signedOut) return <LoginPage onBack={() => setSigningIn(false)} />
    return (
      <LockScreen
        title={businessName}
        subtitle={claimed.locationName}
        footer={
          <>
            <DeliveryNotice delivery={delivery} />
            <Button variant="ghost" icon={KeyRound} label={t('pins.forgotOrLogout')} onPress={() => setRecovering(true)} />
            {recovering ? <RecoverPin claimed={claimed} onSignIn={() => setSigningIn(true)} onForgotPassword={() => setForgotPassword(true)} onCloseShift={() => setToShift(true)} onClose={closeRecovery} /> : null}
          </>
        }
      />
    )
  }

  return (
    <MainProvider value={claimed}>
      <Unlocked claimed={claimed} businessName={businessName} delivery={delivery} toShift={toShift} onShift={() => setToShift(false)}>
        {children}
      </Unlocked>
    </MainProvider>
  )
}

function Unlocked({ claimed, businessName, delivery, toShift, onShift, children }: { toShift: boolean; onShift: () => void; claimed: ClaimedMain; businessName: string; delivery: DeliveryOrders; children: ReactNode }) {
  const { t } = useTranslation('mainAdmin')
  const staff = useStaffSession((s) => s.user)
  const pathname = usePathname()
  const [deliveryOpen, setDeliveryOpen] = useState(false)
  const [loggingOut, setLoggingOut] = useState(false)
  const router = useRouter()
  const touches = useIdleLock(mainEngine.staffIdleMs, mainEngine.keepStaffSession)
  useOwnLocation(claimed.locationId, isAdmin(staff))
  useEffect(() => {
    if (!toShift) return
    onShift()
    if (mayOpen(staff, 'shift')) router.navigate('/main/shift')
  }, [toShift, onShift, staff, router])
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
        label: t('nav:logout'),
        icon: LogOut,
        onPress: () => setLoggingOut(true)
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
      <LogoutSheet claimed={claimed} visible={loggingOut} onClose={() => setLoggingOut(false)} onCloseShift={mayOpen(staff, 'shift') ? () => router.navigate('/main/shift') : undefined} />
      <DeliverySheet
        visible={deliveryOpen}
        onClose={() => setDeliveryOpen(false)}
        onOpenPos={
          mayOpen(staff, 'sell')
            ? () => {
                setDeliveryOpen(false)
                router.navigate('/main/sell')
              }
            : undefined
        }
        delivery={delivery}
      />
    </ShellFrameProvider>
  )
}

/** The admin pages act on the chosen location: here, always this device's own. Signing out empties the store. */
function useOwnLocation(locationId: string, admin: boolean) {
  const loaded = useLocationStore((s) => s.loaded)
  const own = useLocationStore((s) => s.own)
  const fetchLocations = useLocationStore((s) => s.fetchLocations)
  const setOwn = useLocationStore((s) => s.setOwn)
  useEffect(() => {
    if (admin && !loaded) void fetchLocations()
  }, [admin, loaded, fetchLocations])
  useEffect(() => {
    if (own !== locationId) setOwn(locationId)
  }, [own, locationId, setOwn])
}

const styles = StyleSheet.create({ fill: { flex: 1 } })
