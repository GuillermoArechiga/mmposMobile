import { StyleSheet, View } from 'react-native'
import { useRouter } from 'expo-router'
import Constants from 'expo-constants'
import { Link2, RefreshCw } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { theme } from '@/shared/theme/theme'
import { Alert } from '@/shared/ui/Alert'
import { Badge } from '@/shared/ui/Badge'
import { Button } from '@/shared/ui/Button'
import { KeyValue } from '@/shared/ui/KeyValue'
import { SectionCard } from '@/shared/ui/SectionCard'
import { Text } from '@/shared/ui/Text'
import { LinkedDevices } from '../components/LinkedDevices'
import { PrintersBody } from '../components/PrintersBody'
import { SettingsScreen } from '../components/SettingsScreen'
import { StaffPins } from '../components/StaffPins'
import { useMain } from '../hooks/useMain'
import { useMainDataStore } from '../store/useMainDataStore'

/** The settings pages with a single block. */
export function PairingPage() {
  return (
    <SettingsScreen screen="pairing">
      <SectionCard>
        <LinkedDevices />
      </SectionCard>
    </SettingsScreen>
  )
}

export function PinsPage() {
  return (
    <SettingsScreen screen="pins">
      <SectionCard>
        <StaffPins />
      </SectionCard>
    </SettingsScreen>
  )
}

export function PrintersPage() {
  const { posType } = useMain()
  return (
    <SettingsScreen screen="printers">
      <SectionCard>
        <PrintersBody types={posType === 'RESTAURANT' ? ['receipt', 'kitchen'] : ['receipt']} />
      </SectionCard>
    </SettingsScreen>
  )
}

const DISPLAY_STEPS = ['step1', 'step2', 'step3'] as const

/** A phone has no second monitor: the screen facing the customer is another linked device. */
export function CustomerDisplayPage() {
  const { t } = useTranslation('mainAdmin')
  const router = useRouter()
  return (
    <SettingsScreen screen="customer-display">
      <SectionCard>
        <Text>{t('display.body')}</Text>
        {DISPLAY_STEPS.map((step, i) => (
          <View key={step} style={styles.step}>
            <Badge tone="primary" label={String(i + 1)} />
            <Text tone="secondary" style={styles.words}>
              {t(`display.${step}`)}
            </Text>
          </View>
        ))}
        <Button icon={Link2} label={t('display.link')} onPress={() => router.navigate('/main/pairing')} />
      </SectionCard>
    </SettingsScreen>
  )
}

/** The App Store and Google Play update the app, not the app itself. */
export function UpdatesPage() {
  const { t } = useTranslation('mainAdmin')
  return (
    <SettingsScreen screen="updates">
      <SectionCard>
        <KeyValue label={t('updates.installed')} value={`v${Constants.expoConfig?.version ?? ''}`} />
        <Text tone="secondary">{t('updates.body')}</Text>
      </SectionCard>
    </SettingsScreen>
  )
}

/** The copy of a phone's data is the cloud's, not a file. */
export function BackupsPage() {
  const { t } = useTranslation('mainPos')
  const { dateTime } = useFormatters()
  const { data, syncing, problem, lastSyncAt, sync } = useMainDataStore()
  return (
    <SettingsScreen screen="backups">
      <SectionCard>
        <Text tone="secondary">{t('mainAdmin:backups.body')}</Text>
        <View>
          <KeyValue label={t('unsentCount')} value={String(data?.pending ?? 0)} />
          <KeyValue label={t('lastSync')} value={lastSyncAt ? dateTime(lastSyncAt) : t('notYet')} />
        </View>
        {data?.pending ? <Alert kind="warning" message={t('mainAdmin:backups.warning')} /> : null}
        {problem ? <Alert kind={problem === 'offline' ? 'info' : 'warning'} message={t(`problems.${problem}`)} /> : null}
        <Button icon={RefreshCw} label={t('syncNow')} loading={syncing} onPress={() => void sync()} />
      </SectionCard>
    </SettingsScreen>
  )
}

const styles = StyleSheet.create({
  step: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md },
  words: { flex: 1 }
})
