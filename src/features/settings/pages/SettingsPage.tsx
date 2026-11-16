import { useState } from 'react'
import { Alert } from 'react-native'
import { useRouter } from 'expo-router'
import Constants from 'expo-constants'
import { useTranslation } from 'react-i18next'
import { useLinkStore } from '@/shared/lan/linkStore'
import { Button } from '@/shared/ui/Button'
import { Card } from '@/shared/ui/Card'
import { LanguageSelector } from '@/shared/ui/LanguageSelector'
import { Row } from '@/shared/ui/Row'
import { SectionHeader } from '@/shared/ui/SectionHeader'
import { Text } from '@/shared/ui/Text'
import { LANGUAGES } from '@/i18n/language'
import { useLanguageStore } from '@/i18n/languageStore'
import { ManagerScreen } from '@/features/manager/components/ManagerScreen'
import { useBusinessStore } from '@/features/business/store/useBusinessStore'
import { SETUP_ROUTE } from '@/features/setup/domain/modes'
import { useDeviceModeStore } from '@/features/setup/store/useDeviceModeStore'

const HUB = [
  { route: '/manager/reports', title: 'hubReports', hint: 'hubReportsHint' },
  { route: '/manager/team', title: 'hubTeam', hint: 'hubTeamHint' },
  { route: '/manager/locations', title: 'hubLocations', hint: 'hubLocationsHint' },
  { route: '/manager/business', title: 'hubBusiness', hint: 'hubBusinessHint' }
] as const

/** "More": language, the business and main device this phone shows, and unlinking / changing mode. */
export function SettingsPage() {
  const { t } = useTranslation('settings')
  const router = useRouter()
  const language = useLanguageStore((s) => s.language)
  const setChoice = useLanguageStore((s) => s.setChoice)
  const context = useBusinessStore((s) => s.context)
  const locations = useBusinessStore((s) => s.locations)
  const locationId = useBusinessStore((s) => s.locationId)
  const mainName = useLinkStore((s) => s.mainName)
  const url = useLinkStore((s) => s.url)
  const deviceName = useLinkStore((s) => s.deviceName)
  const unlink = useLinkStore((s) => s.unlink)
  const clearMode = useDeviceModeStore((s) => s.clearMode)
  const [busy, setBusy] = useState(false)

  const locationName = locations.find((l) => l.id === locationId)?.name ?? t('allLocations')

  function confirmUnlink() {
    Alert.alert(t('unlinkTitle'), t('unlinkBody'), [
      { text: t('common:cancel'), style: 'cancel' },
      {
        text: t('unlinkConfirm'),
        style: 'destructive',
        onPress: async () => {
          setBusy(true)
          try {
            await unlink()
          } finally {
            setBusy(false)
          }
        }
      }
    ])
  }

  async function changeMode() {
    await clearMode()
    router.replace(SETUP_ROUTE)
  }

  return (
    <ManagerScreen title={t('title')} withLocation={false}>
      <Card>
        <SectionHeader title={t('manageTitle')} />
        {HUB.map((entry) => (
          <Row
            key={entry.route}
            title={t(entry.title)}
            subtitle={t(entry.hint)}
            onPress={() => router.navigate(entry.route as never)}
          />
        ))}
      </Card>

      <Card>
        <SectionHeader title={t('language')} />
        <LanguageSelector languages={LANGUAGES} value={language} onChange={(code) => void setChoice(code)} />
        <Text variant="caption" tone="muted">
          {t('languageHelp')}
        </Text>
      </Card>

      <Card>
        <SectionHeader title={t('business')} />
        <Row title={context?.business?.name || '—'} subtitle={context?.business?.address} />
        <Row title={t('location')} right={<Text>{locationName}</Text>} />
      </Card>

      <Card>
        <SectionHeader title={t('mainDevice')} />
        <Row title={mainName || '—'} subtitle={url} />
        <Row title={t('thisDevice')} right={<Text>{deviceName || '—'}</Text>} />
        <Row title={t('appVersion')} right={<Text>{Constants.expoConfig?.version ?? '—'}</Text>} />
      </Card>

      <Button variant="outline" label={t('changeMode')} onPress={() => void changeMode()} />
      <Button variant="danger" label={t('unlink')} onPress={confirmUnlink} loading={busy} />
    </ManagerScreen>
  )
}
