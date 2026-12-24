import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { KeyRound, MapPin, MonitorSmartphone } from 'lucide-react-native'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { Button } from '@/shared/ui/Button'
import { Card } from '@/shared/ui/Card'
import { SheetModal } from '@/shared/ui/SheetModal'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { AuthShell } from '@/features/auth/components/AuthShell'
import { useAuthStore } from '@/features/auth/store/useAuthStore'
import { useChangeMode } from '@/features/setup/hooks/useChangeMode'
import type { MainConflict } from '../store/createMainStore'
import { LeaveProblem } from '../components/LeaveProblem'
import { useMainPosStore } from '../store/useMainPosStore'

/**
 * Another device is this location's main (the desktop's MainConflictScreen): this one never sells on its own here.
 * It connects as a secondary, takes another location, or an admin makes it the main with their password.
 */
export function MainConflictPage({ conflict }: { conflict: MainConflict }) {
  const { t } = useTranslation('mainPos')
  const { dateTime } = useFormatters()
  const { transfer, leave, dismissConflict, clearError, busy, error } = useMainPosStore()
  const logout = useAuthStore((s) => s.logout)
  const changeMode = useChangeMode()
  const [taking, setTaking] = useState(false)
  const [password, setPassword] = useState('')
  const { main, source } = conflict
  const isSetup = source === 'setup'

  async function connectAsSecondary(options?: { discard: boolean }) {
    if (!(await leave(options))) return
    await logout()
    await changeMode()
  }
  function closeTransfer() {
    setTaking(false)
    setPassword('')
    clearError()
  }

  return (
    <AuthShell title={t('conflictTitle')} subtitle={t(isSetup ? 'conflictBody' : 'conflictStartupBody')}>
      <Card>
        <Text variant="caption" tone="muted">
          {t('currentMain')}
        </Text>
        <Text weight="semibold">{main.name || '—'}</Text>
        <Text variant="caption" tone="muted">
          {t('lastSeen', { time: main.lastSeenAt ? dateTime(main.lastSeenAt) : t('never') })}
        </Text>
      </Card>

      {taking ? null : <LeaveProblem onDiscard={() => void connectAsSecondary({ discard: true })} />}
      <Button icon={MonitorSmartphone} label={t('connectAsSecondary')} disabled={busy} onPress={() => void connectAsSecondary()} />
      <Text variant="caption" tone="muted">
        {t('connectAsSecondaryHint')}
      </Text>
      <Button variant="outline" icon={KeyRound} label={t('makeThisMain')} disabled={busy} onPress={() => setTaking(true)} />
      <Text variant="caption" tone="muted">
        {t('makeThisMainHint')}
      </Text>
      {isSetup ? <Button variant="ghost" icon={MapPin} label={t('pickAnotherLocation')} disabled={busy} onPress={dismissConflict} /> : null}

      <SheetModal visible={taking} title={t('makeThisMain')} onClose={closeTransfer}>
        <Text>{t('transferBody', { name: main.name || '—' })}</Text>
        <TextField
          label={t('adminPassword')}
          value={password}
          onChangeText={setPassword}
          secret
          showLabel={t('auth:showPassword')}
          hideLabel={t('auth:hidePassword')}
          autoComplete="current-password"
          textContentType="password"
          error={error ? t(`errors.${error}`) : null}
        />
        <Button label={t('transferConfirm')} loading={busy} disabled={!password} onPress={() => void transfer(password)} />
      </SheetModal>
    </AuthShell>
  )
}
