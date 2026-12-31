import { useState } from 'react'
import { useRouter } from 'expo-router'
import { StyleSheet, View } from 'react-native'
import { Database, Monitor, RefreshCw, ShoppingBag, SlidersHorizontal, UtensilsCrossed } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { useAutoSave } from '@/shared/hooks/useAutoSave'
import { useStaffSession } from '@/shared/lan/staffSession'
import { queryKey } from '@/shared/query/queryState'
import { theme } from '@/shared/theme/theme'
import { Alert } from '@/shared/ui/Alert'
import { AutoSaveStatus } from '@/shared/ui/AutoSaveStatus'
import { Button } from '@/shared/ui/Button'
import { confirmAction } from '@/shared/ui/confirm'
import { QueryBoundary } from '@/shared/ui/QueryBoundary'
import { Row } from '@/shared/ui/Row'
import { ResponsiveGrid } from '@/shared/ui/ResponsiveGrid'
import { SectionCard } from '@/shared/ui/SectionCard'
import { FormSkeleton } from '@/shared/ui/Skeleton'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { LoginPage } from '@/features/auth/pages/LoginPage'
import { useAuthStore } from '@/features/auth/store/useAuthStore'
import { MenuPhotosSwitch } from '@/features/pos/components/MenuPhotosSwitch'
import { DeviceStatus } from '../components/DeviceStatus'
import { LogoutMain } from '../components/LogoutMain'
import { OptionCard } from '../components/OptionCard'
import { PhoneRecoverySwitch } from '../components/PhoneRecoverySwitch'
import { SettingsScreen } from '../components/SettingsScreen'
import type { PosType } from '../domain/mainClaim'
import { isAdmin, mayOpen } from '../domain/mainMenu'
import type { SyncProblem } from '../domain/syncProblem'
import { useMain } from '../hooks/useMain'
import { useErrorText } from '@/shared/hooks/useErrorText'
import { useWork } from '@/shared/hooks/useWork'
import type { OwnDevice } from '../schemas'
import { mainSettingsService } from '../services/mainSettingsService'
import { useMainDataStore } from '../store/useMainDataStore'
import { useMainPosStore } from '../store/useMainPosStore'

/** This device (the desktop's Settings → Device): its name, whether it is a shop or a restaurant, and its data. */
export function DevicePage() {
  const router = useRouter()
  const staff = useStaffSession((s) => s.user)
  const admin = isAdmin(staff)
  const claimed = useMain()
  const signedOut = useAuthStore((s) => s.status === 'signedOut')
  const [signingIn, setSigningIn] = useState(false)

  if (signingIn && signedOut) return <LoginPage onBack={() => setSigningIn(false)} />
  return (
    <SettingsScreen screen="device">
      {admin ? <OwnDeviceCard /> : null}
      {admin ? <PosTypeCard /> : <SetupLinks />}
      <SectionCard>
        <MenuPhotosSwitch />
      </SectionCard>
      {admin ? <PhoneRecoverySwitch /> : null}
      <DeviceStatus onSignIn={() => setSigningIn(true)} />
      {admin ? <ResyncCard /> : null}
      <LogoutMain claimed={claimed} onCloseShift={mayOpen(staff, 'shift') ? () => router.navigate('/main/shift') : undefined} />
    </SettingsScreen>
  )
}

const SETUP_LINKS = [
  { screen: 'pairing', name: 'settings.pairing' },
  { screen: 'printers', name: 'settings.printers' },
  { screen: 'customer-display', name: 'settings.customerDisplay' },
  { screen: 'pins', name: 'settings.staffPins' }
] as const

/** Whoever may set up the till without being an administrator has no Settings: these pages open from here. */
function SetupLinks() {
  const { t } = useTranslation('mainAdmin')
  const router = useRouter()
  const staff = useStaffSession((s) => s.user)
  const links = SETUP_LINKS.filter((link) => mayOpen(staff, link.screen))
  if (links.length === 0) return null
  return (
    <SectionCard>
      <View>
        {links.map(({ screen, name }) => (
          <Row key={screen} title={t(name)} onPress={() => router.navigate(`/main/${screen}` as never)} />
        ))}
      </View>
    </SectionCard>
  )
}

function OwnDeviceCard() {
  const { t } = useTranslation('mainAdmin')
  const device = useLiveQuery<OwnDevice>({
    cacheKey: queryKey('main', 'device', {}),
    fetcher: mainSettingsService.device
  })
  return (
    <QueryBoundary state={device} onRetry={() => void device.refetch()} skeleton={<FormSkeleton fields={2} label={t('device.thisTerminal')} />}>
      {(own) => <NameForm key={own.name} device={own} />}
    </QueryBoundary>
  )
}

function NameForm({ device }: { device: OwnDevice }) {
  const { t } = useTranslation('mainAdmin')
  const errorText = useErrorText()
  const [name, setName] = useState(device.name)
  const { saving, invalid, error } = useAutoSave({
    data: name,
    validate: (value) => value.trim() !== '',
    onSave: async (value) => void (await mainSettingsService.renameDevice(value))
  })
  return (
    <SectionCard icon={Monitor} title={t('device.thisTerminal')} subtitle={t('device.terminalDesc')}>
      <TextField label={t('device.name')} value={name} onChangeText={setName} maxLength={60} />
      <View style={styles.identifier}>
        <Text variant="label">{t('device.identifier')}</Text>
        <Text variant="caption" selectable>
          {device.deviceIdentifier}
        </Text>
      </View>
      <AutoSaveStatus saving={saving} invalid={invalid} error={error ? errorText(error) : null} />
    </SectionCard>
  )
}

const POS_TYPES = [
  {
    value: 'RETAIL',
    name: 'device.retail',
    icon: ShoppingBag,
    color: theme.color.info
  },
  {
    value: 'RESTAURANT',
    name: 'device.restaurant',
    icon: UtensilsCrossed,
    color: theme.color.warning
  }
] as const satisfies readonly {
  value: PosType
  name: string
  icon: unknown
  color: string
}[]

function PosTypeCard() {
  const { t } = useTranslation('mainAdmin')
  const { posType } = useMain()
  const setPosType = useMainPosStore((s) => s.setPosType)
  const { busy, failure, run } = useWork()
  return (
    <SectionCard icon={SlidersHorizontal} title={t('device.posType')} subtitle={t('device.posTypeHint')}>
      <ResponsiveGrid minItem={260} max={2}>
        {POS_TYPES.map(({ value, name, icon, color }) => (
          <OptionCard
            key={value}
            icon={icon}
            color={color}
            title={t(name)}
            body={t(`device.posType${value}`)}
            selected={posType === value}
            tag={t('device.active')}
            disabled={busy}
            onPress={() =>
              confirmAction({
                title: t('device.changeTitle'),
                body: t('device.changeBody'),
                confirmLabel: t('device.change'),
                cancelLabel: t('common:cancel'),
                onConfirm: () => void run(() => setPosType(value))
              })
            }
          />
        ))}
      </ResponsiveGrid>
      {failure ? <Alert message={failure} /> : null}
    </SectionCard>
  )
}

const RESYNC_WORDS: Record<SyncProblem, string> = {
  offline: 'device.resyncOffline',
  signIn: 'device.resyncSession',
  update: 'device.resyncUpdate',
  subscription: 'mainPos:problems.subscription',
  partial: 'device.resyncFailed'
}

/** Sends what is waiting and downloads the business again. */
function ResyncCard() {
  const { t } = useTranslation('mainAdmin')
  const { syncing, resync } = useMainDataStore()
  const [working, setWorking] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const start = async () => {
    setWorking(true)
    setFailure(null)
    const problem = await resync()
    if (typeof problem === 'string') setFailure(t(RESYNC_WORDS[problem]))
    else if (problem) setFailure(t('device.resyncPending', { count: problem.unsent }))
    setWorking(false)
  }
  return (
    <SectionCard icon={Database} title={t('device.resyncTitle')} subtitle={t('device.resyncDesc')}>
      {failure ? <Alert kind="warning" message={failure} /> : null}
      <Button
        variant="outline"
        icon={RefreshCw}
        label={t(working ? 'device.resyncRunning' : 'device.resyncButton')}
        loading={working}
        disabled={syncing}
        onPress={() =>
          confirmAction({
            title: t('device.resyncButton'),
            body: t('device.resyncConfirm'),
            confirmLabel: t('device.resyncButton'),
            cancelLabel: t('common:cancel'),
            onConfirm: () => void start()
          })
        }
      />
    </SectionCard>
  )
}

const styles = StyleSheet.create({ identifier: { gap: theme.space.xs } })
