import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, KeyRound, LogIn, Printer, RefreshCw, TabletSmartphone } from 'lucide-react-native'
import { useKeepAwake } from 'expo-keep-awake'
import { staffMay } from '@/shared/lan/staffPermissions'
import { useStaffSession } from '@/shared/lan/staffSession'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { theme } from '@/shared/theme/theme'
import { Alert } from '@/shared/ui/Alert'
import { Button } from '@/shared/ui/Button'
import { Card } from '@/shared/ui/Card'
import { confirmAction } from '@/shared/ui/confirm'
import { KeyValue } from '@/shared/ui/KeyValue'
import { ProgressBar } from '@/shared/ui/ProgressBar'
import { Text } from '@/shared/ui/Text'
import { TextLink } from '@/shared/ui/TextLink'
import { AuthShell } from '@/features/auth/components/AuthShell'
import { LoginPage } from '@/features/auth/pages/LoginPage'
import { useAuthStore } from '@/features/auth/store/useAuthStore'
import { useChangeMode } from '@/features/setup/hooks/useChangeMode'
import { MenuPhotosSwitch } from '@/features/pos/components/MenuPhotosSwitch'
import { posKind } from '@/features/pos/domain/menu'
import { AdminPinSheet } from '../components/AdminPinSheet'
import { ForgotPinSheet } from '../components/ForgotPinSheet'
import { LeaveProblem } from '../components/LeaveProblem'
import { LinkedDevicesSheet } from '../components/LinkedDevicesSheet'
import { PrintersSheet } from '../components/PrintersSheet'
import { StaffPinsSheet } from '../components/StaffPinsSheet'
import type { ClaimedMain } from '../domain/mainClaim'
import { useMainDataStore } from '../store/useMainDataStore'
import { useMainPosStore } from '../store/useMainPosStore'

/** What this device holds and whether the server has it. `onSell` goes back to selling, once it can. */
export function MainHomePage({ claimed, onSell }: { claimed: ClaimedMain; onSell?: () => void }) {
  const { t } = useTranslation('mainPos')
  const { dateTime } = useFormatters()
  const signedOut = useAuthStore((s) => s.status === 'signedOut')
  const account = useAuthStore((s) => s.user)
  const { phase, data, syncing, progress, problem, lastSyncAt, sync } = useMainDataStore()
  const { leave, busy } = useMainPosStore()
  const changeMode = useChangeMode()
  const [signingIn, setSigningIn] = useState(false)
  const [printersOpen, setPrintersOpen] = useState(false)
  const [linkedOpen, setLinkedOpen] = useState(false)
  const [pinsOpen, setPinsOpen] = useState(false)
  const [forgotOpen, setForgotOpen] = useState(false)
  /** Leaving, waiting for an administrator's PIN. */
  const [leaving, setLeaving] = useState<{ discard: boolean } | null>(null)
  const canSetUp = staffMay(
    useStaffSession((s) => s.user),
    'setup'
  )
  // The linked devices stop working when this one goes to sleep.
  useKeepAwake()

  if (signingIn && signedOut) return <LoginPage onBack={() => setSigningIn(false)} />

  const goAway = async (options: { discard: boolean }) => {
    setLeaving(null)
    if (await leave(options)) await changeMode()
  }
  // Data that never arrived or cannot be opened has no PINs to check: only then does it leave without one.
  const askToLeave = (discard: boolean) => (phase === 'ready' ? setLeaving({ discard }) : void goAway({ discard }))
  const shown = signedOut ? 'signIn' : problem
  const secondary = onSell ? 'outline' : 'primary'
  const downloading = phase === 'downloading'

  return (
    <AuthShell title={t('readyTitle')} subtitle={t('readyBody', { location: claimed.locationName })}>
      {onSell ? <Button icon={ArrowLeft} label={t('backToSelling')} onPress={onSell} /> : null}
      {phase === 'failed' ? <Alert message={t('dataFailed')} /> : null}
      {downloading ? (
        <Card>
          <Text weight="semibold">{t('downloading')}</Text>
          {progress ? (
            <>
              <View style={styles.bar}>
                <ProgressBar value={(100 * progress.done) / progress.total} />
              </View>
              <Text variant="caption" tone="muted">
                {t('downloadingStep', { done: progress.done + 1, total: progress.total })}
              </Text>
            </>
          ) : null}
          <Text variant="caption" tone="muted">
            {t('downloadingHint')}
          </Text>
        </Card>
      ) : null}
      {phase === 'ready' && data ? (
        <Card>
          <KeyValue label={t('items')} value={String(data.items)} />
          <KeyValue label={t('staff')} value={String(data.staff)} />
          <KeyValue label={t('unsentCount')} value={String(data.pending)} />
          <KeyValue label={t('lastSync')} value={lastSyncAt ? dateTime(lastSyncAt) : t('notYet')} />
        </Card>
      ) : null}
      {phase === 'ready' ? (
        <Card>
          <MenuPhotosSwitch />
        </Card>
      ) : null}
      {shown ? <Alert kind={shown === 'offline' ? 'info' : 'warning'} message={t(`problems.${shown}`)} /> : null}
      {data?.blocked ? <Alert message={t('blocked', { count: data.blocked })} /> : null}

      {signedOut ? (
        <Button variant={secondary} icon={LogIn} label={t('signIn')} onPress={() => setSigningIn(true)} />
      ) : (
        <Button variant={secondary} icon={RefreshCw} label={t('syncNow')} loading={syncing} disabled={phase === 'closed' || phase === 'failed'} onPress={() => void sync()} />
      )}
      {phase === 'ready' ? (
        <>
          <Button variant="outline" icon={Printer} label={t('printers.title')} disabled={!canSetUp} onPress={() => setPrintersOpen(true)} />
          <Button variant="outline" icon={TabletSmartphone} label={t('linked.title')} disabled={!canSetUp} onPress={() => setLinkedOpen(true)} />
          <Button variant="outline" icon={KeyRound} label={t('pins.title')} disabled={!canSetUp} onPress={() => setPinsOpen(true)} />
          {canSetUp ? null : (
            <Text variant="caption" tone="muted">
              {t('managersOnly')}
            </Text>
          )}
          <PrintersSheet visible={printersOpen && canSetUp} restaurant={posKind(claimed.posType) === 'restaurant'} onClose={() => setPrintersOpen(false)} />
          <StaffPinsSheet visible={pinsOpen && canSetUp} onClose={() => setPinsOpen(false)} />
          <AdminPinSheet visible={leaving !== null} onClose={() => setLeaving(null)} onAllowed={() => void goAway(leaving ?? { discard: false })} />
          {account?.role === 'ADMIN' && !signedOut ? (
            <>
              <TextLink label={t('pins.forgot')} onPress={() => setForgotOpen(true)} />
              <ForgotPinSheet visible={forgotOpen} account={{ id: account.id, name: account.name ?? '' }} onClose={() => setForgotOpen(false)} />
            </>
          ) : null}
          <LinkedDevicesSheet visible={linkedOpen && canSetUp} onClose={() => setLinkedOpen(false)} />
        </>
      ) : null}
      <LeaveProblem onDiscard={() => askToLeave(true)} />
      <Button
        variant="dangerSoft"
        label={t('leave')}
        loading={busy}
        disabled={phase === 'closed'}
        onPress={() =>
          confirmAction({
            title: t('leaveTitle'),
            body: t('leaveBody', { location: claimed.locationName }),
            confirmLabel: t('leave'),
            cancelLabel: t('common:cancel'),
            onConfirm: () => askToLeave(false)
          })
        }
      />
    </AuthShell>
  )
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', paddingVertical: theme.space.sm }
})
