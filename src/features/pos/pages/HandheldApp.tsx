import { useEffect, useRef, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useRouter } from 'expo-router'
import { Lock, MoreVertical, Unlink, WifiOff } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { userMessageKey } from '@/shared/api/errors'
import { useFormatSettings } from '@/shared/format/formatSettings'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { useLinkStore } from '@/shared/lan/linkStore'
import { HANDHELD_MIN_API_VERSION } from '@/shared/lan/pairing'
import { useMainLive } from '@/shared/lan/useMainLive'
import { useStaffSession } from '@/shared/lan/staffSession'
import { queryKey } from '@/shared/query/queryState'
import { theme } from '@/shared/theme/theme'
import { Button } from '@/shared/ui/Button'
import { Card } from '@/shared/ui/Card'
import { ContentColumn } from '@/shared/ui/ContentColumn'
import { confirmAction } from '@/shared/ui/confirm'
import { IconButton } from '@/shared/ui/IconButton'
import { SheetModal } from '@/shared/ui/SheetModal'
import { LoadingState } from '@/shared/ui/StateViews'
import { Text } from '@/shared/ui/Text'
import { LinkedSuccess } from '@/features/link/components/LinkedSuccess'
import { LinkPage } from '@/features/link/pages/LinkPage'
import { SETUP_ROUTE } from '@/features/setup/domain/modes'
import { useDeviceModeStore } from '@/features/setup/store/useDeviceModeStore'
import { posKind } from '../domain/menu'
import type { PosContext, Shift } from '../schemas'
import { posService } from '../services/posService'
import { usePosSession } from '../store/usePosSession'
import { LockScreen } from './LockScreen'
import { OpenShiftPage } from './OpenShiftPage'
import { RestaurantPos } from './RestaurantPos'
import { RetailPos } from './RetailPos'

/** Locks after this long without a touch (the main also ends idle sessions, after 15 minutes). */
const IDLE_LOCK_MS = 3 * 60 * 1000

/**
 * The handheld (mobile POS, D19): local only. Linked to a main → its context → a staff PIN → an open shift → the
 * restaurant or retail POS, chosen by the main's POS type. Nothing is stored on the phone but the link.
 */
export function HandheldApp() {
  const status = useLinkStore((s) => s.status)
  const hydrate = useLinkStore((s) => s.hydrate)
  const justLinked = useLinkStore((s) => s.justLinked)
  const ackLinked = useLinkStore((s) => s.ackLinked)
  const mainName = useLinkStore((s) => s.mainName)
  const deviceName = useLinkStore((s) => s.deviceName)
  const changeMode = useChangeMode()

  useEffect(() => {
    if (status === 'loading') void hydrate()
  }, [status, hydrate])

  if (status === 'loading') return <LoadingState />
  if (status === 'unlinked') return <LinkPage minApiVersion={HANDHELD_MIN_API_VERSION} onBack={changeMode} />
  // Just linked: say so (and to which main) for a moment before the POS opens.
  if (justLinked) return <LinkedSuccess mainName={mainName} deviceName={deviceName} onDone={ackLinked} />
  return <LinkedPos />
}

function useChangeMode() {
  const router = useRouter()
  const clearMode = useDeviceModeStore((s) => s.clearMode)
  return async () => {
    await clearMode()
    router.replace(SETUP_ROUTE)
  }
}

function LinkedPos() {
  const { t } = useTranslation('pos')
  const mainName = useLinkStore((s) => s.mainName)
  const savedPosType = useLinkStore((s) => s.posType)
  const setContext = usePosSession((s) => s.setContext)
  const context = useLiveQuery<PosContext>({
    cacheKey: queryKey('lan', 'context'),
    fetcher: () => posService.context()
  })
  const staff = useStaffSession((s) => s.user)

  const business = context.data?.business ?? null
  const device = context.data?.device ?? null
  useEffect(() => {
    if (!context.data) return
    useFormatSettings.getState().setCurrency(business?.currency)
    setContext({
      kind: posKind(device?.posType ?? savedPosType),
      locationId: device?.locationId ?? null,
      businessName: business?.name ?? null,
      mainName
    })
  }, [context.data, business, device, savedPosType, mainName, setContext])

  if (!context.data) {
    return context.error ? <Problem title={t(userMessageKey(context.error))} onRetry={() => void context.refetch()} /> : <Problem title={t('gate.connecting')} waiting />
  }
  if (!context.data.signedIn) return <Problem title={t('gate.notSignedInTitle')} body={t('gate.notSignedInBody')} onRetry={() => void context.refetch()} />
  if (!device?.locationId) return <Problem title={t('gate.noLocationTitle')} body={t('gate.noLocationBody')} onRetry={() => void context.refetch()} />

  const title = business?.name || mainName || 'mmPos'
  if (!staff) return <LockScreen title={title} subtitle={mainName} footer={<OptionsButton />} />
  return <UnlockedPos locationId={device.locationId} />
}

function UnlockedPos({ locationId }: { locationId: string }) {
  const kind = usePosSession((s) => s.kind)
  const liveTick = usePosSession((s) => s.liveTick)
  const bump = usePosSession((s) => s.bump)
  const setLiveDown = usePosSession((s) => s.setLiveDown)
  const shift = useLiveQuery<Shift | null>({
    cacheKey: queryKey('lan', 'shift', { locationId, liveTick }),
    fetcher: async () => (await posService.activeShift(locationId)) ?? null
  })
  useMainLive(bump, setLiveDown)

  // Idle auto-lock: any touch restarts the countdown.
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const touch = () => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => posService.lock('idle'), IDLE_LOCK_MS)
  }
  useEffect(() => {
    touch()
    return () => {
      if (timer.current) clearTimeout(timer.current)
    }
    // Start the countdown once per unlock; touches restart it.
  }, [])

  let content: React.ReactNode
  if (shift.status === 'loading' && !shift.data) content = <LoadingState />
  else if (!shift.data) content = <OpenShiftPage locationId={locationId} onOpened={() => void shift.refetch()} />
  else content = kind === 'restaurant' ? <RestaurantPos shiftId={shift.data.id} /> : <RetailPos shiftId={shift.data.id} />

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right', 'bottom']}>
      <View
        style={styles.fill}
        onStartShouldSetResponderCapture={() => {
          touch()
          return false
        }}
      >
        <TopBar />
        {content}
      </View>
    </SafeAreaView>
  )
}

function TopBar() {
  const { t } = useTranslation('pos')
  const { t: tUser } = useTranslation('user')
  const user = useStaffSession((s) => s.user)
  const liveDown = usePosSession((s) => s.liveDown)
  const name = [user?.name, user?.lastName].filter(Boolean).join(' ')
  return (
    <View>
      <View style={styles.bar}>
        <View style={styles.avatar}>
          <Text weight="bold" style={styles.avatarText}>
            {(user?.name?.[0] ?? '?').toUpperCase()}
          </Text>
        </View>
        <View style={styles.fill}>
          <Text weight="semibold" numberOfLines={1}>
            {name || '—'}
          </Text>
          <Text variant="caption" tone="muted" numberOfLines={1}>
            {tUser(`roles.${user?.role}`, { defaultValue: user?.role ?? '' })}
          </Text>
        </View>
        <IconButton icon={Lock} label={t('bar.lock')} onPress={() => posService.lock('user')} />
        <OptionsButton />
      </View>
      {liveDown ? (
        <View style={styles.offline}>
          <WifiOff size={14} color={theme.color.warning} />
          <Text variant="caption" style={styles.offlineText}>
            {t('bar.offline')}
          </Text>
        </View>
      ) : null}
    </View>
  )
}

function OptionsButton() {
  const { t } = useTranslation('pos')
  const [open, setOpen] = useState(false)
  const unlink = useLinkStore((s) => s.unlink)
  const changeMode = useChangeMode()
  return (
    <>
      <IconButton icon={MoreVertical} label={t('bar.options')} onPress={() => setOpen(true)} />
      <SheetModal visible={open} title={t('bar.options')} onClose={() => setOpen(false)}>
        <Button variant="outline" label={t('gate.changeMode')} onPress={() => void changeMode()} />
        <Button
          variant="dangerSoft"
          icon={Unlink}
          label={t('gate.unlink')}
          onPress={() =>
            confirmAction({
              title: t('gate.unlinkConfirmTitle'),
              body: t('gate.unlinkConfirmBody'),
              confirmLabel: t('gate.unlink'),
              cancelLabel: t('cancel.keep'),
              onConfirm: async () => {
                posService.lock('user')
                setOpen(false)
                await unlink()
              }
            })
          }
        />
      </SheetModal>
    </>
  )
}

function Problem({ title, body, onRetry, waiting }: { title: string; body?: string; onRetry?: () => void; waiting?: boolean }) {
  const { t } = useTranslation('pos')
  return (
    <SafeAreaView style={[styles.safe, styles.center]}>
      <ContentColumn max="form">
        <Card>
          <View style={styles.problem}>
            <Text variant="heading">{title}</Text>
            {body ? <Text tone="secondary">{body}</Text> : null}
            {waiting ? <LoadingState /> : null}
            {onRetry ? <Button label={t('gate.retry')} onPress={onRetry} /> : null}
            <OptionsButton />
          </View>
        </Card>
      </ContentColumn>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.color.page },
  fill: { flex: 1 },
  center: { justifyContent: 'center', padding: theme.gutter },
  problem: { gap: theme.space.lg },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space.md,
    paddingHorizontal: theme.gutter,
    paddingVertical: theme.space.sm,
    borderBottomWidth: theme.borderWidth,
    borderBottomColor: theme.color.border
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.color.primary
  },
  avatarText: { color: theme.color.on.primary },
  offline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space.sm,
    paddingHorizontal: theme.gutter,
    paddingVertical: theme.space.xs,
    backgroundColor: theme.color.warningTint
  },
  offlineText: { color: theme.color.warning }
})
