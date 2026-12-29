import type { ReactNode } from 'react'
import { LogIn, RefreshCw } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { Alert } from '@/shared/ui/Alert'
import { Button } from '@/shared/ui/Button'
import { Card } from '@/shared/ui/Card'
import { KeyValue } from '@/shared/ui/KeyValue'
import { useAuthStore } from '@/features/auth/store/useAuthStore'
import { useMainDataStore } from '../store/useMainDataStore'

/** What this device holds, whether the server has it, and catching up now. `above` goes on top of its button. */
export function DeviceStatus({ onSignIn, above }: { onSignIn: () => void; above?: ReactNode }) {
  const { t } = useTranslation('mainPos')
  const { dateTime } = useFormatters()
  const signedOut = useAuthStore((s) => s.status === 'signedOut')
  const { phase, data, syncing, problem, lastSyncAt, sync } = useMainDataStore()
  const shown = signedOut ? 'signIn' : problem
  return (
    <>
      {phase === 'ready' && data ? (
        <Card>
          <KeyValue label={t('items')} value={String(data.items)} />
          <KeyValue label={t('staff')} value={String(data.staff)} />
          <KeyValue label={t('unsentCount')} value={String(data.pending)} />
          <KeyValue label={t('lastSync')} value={lastSyncAt ? dateTime(lastSyncAt) : t('notYet')} />
        </Card>
      ) : null}
      {shown ? <Alert kind={shown === 'offline' ? 'info' : 'warning'} message={t(`problems.${shown}`)} /> : null}
      {data?.blocked ? <Alert message={t('blocked', { count: data.blocked })} /> : null}
      {above}
      {signedOut ? (
        <Button variant="outline" icon={LogIn} label={t('signIn')} onPress={onSignIn} />
      ) : (
        <Button variant="outline" icon={RefreshCw} label={t('syncNow')} loading={syncing} disabled={phase === 'closed' || phase === 'failed'} onPress={() => void sync()} />
      )}
    </>
  )
}
