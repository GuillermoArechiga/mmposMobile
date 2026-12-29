import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { ArrowLeft } from 'lucide-react-native'
import { useKeepAwake } from 'expo-keep-awake'
import { theme } from '@/shared/theme/theme'
import { Alert } from '@/shared/ui/Alert'
import { Button } from '@/shared/ui/Button'
import { Card } from '@/shared/ui/Card'
import { ProgressBar } from '@/shared/ui/ProgressBar'
import { Text } from '@/shared/ui/Text'
import { AuthShell } from '@/features/auth/components/AuthShell'
import { LoginPage } from '@/features/auth/pages/LoginPage'
import { useAuthStore } from '@/features/auth/store/useAuthStore'
import { DeviceStatus } from '../components/DeviceStatus'
import { LogoutMain } from '../components/LogoutMain'
import type { ClaimedMain } from '../domain/mainClaim'
import { useMainDataStore } from '../store/useMainDataStore'

/**
 * This device while nobody has unlocked it: its first download, what it holds and whether the server has it. `onBack`
 * returns to the lock screen, once it can sell. DevicePage is the same with someone unlocked.
 */
export function MainHomePage({ claimed, onBack }: { claimed: ClaimedMain; onBack?: () => void }) {
  const { t } = useTranslation('mainPos')
  const signedOut = useAuthStore((s) => s.status === 'signedOut')
  const { phase, progress } = useMainDataStore()
  const [signingIn, setSigningIn] = useState(false)
  // The linked devices stop working when this one goes to sleep.
  useKeepAwake()

  if (signingIn && signedOut) return <LoginPage onBack={() => setSigningIn(false)} />

  return (
    <AuthShell title={t('readyTitle')} subtitle={t('readyBody', { location: claimed.locationName })}>
      {phase === 'failed' ? <Alert message={t('dataFailed')} /> : null}
      {phase === 'downloading' ? (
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
      <DeviceStatus
        onSignIn={() => setSigningIn(true)}
        above={onBack ? <Button icon={ArrowLeft} label={t('common:back')} onPress={onBack} /> : null}
      />
      <LogoutMain claimed={claimed} locked />
    </AuthShell>
  )
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', paddingVertical: theme.space.sm }
})
