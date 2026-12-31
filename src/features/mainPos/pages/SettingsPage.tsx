import { StyleSheet } from 'react-native'
import { useRouter } from 'expo-router'
import { Settings } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { FEATURES } from '@/shared/config/features'
import { theme } from '@/shared/theme/theme'
import { ResponsiveGrid } from '@/shared/ui/ResponsiveGrid'
import { NavCard } from '@/shared/ui/NavCard'
import { AppScreen } from '@/features/shell/components/AppScreen'
import { SETTINGS_ICONS } from '../components/settingsIcons'
import { settingsCards } from '../domain/mainMenu'
import { useMain } from '../hooks/useMain'

/** The desktop's Settings: a card for every page of it. */
export function SettingsPage() {
  const { t } = useTranslation('mainAdmin')
  const router = useRouter()
  const cards = settingsCards(useMain().posType === 'RESTAURANT').filter((card) => card.screen !== 'integrations' || FEATURES.integrations)
  return (
    <AppScreen icon={Settings} hue="orange" title={t('settings.title')} subtitle={t('settings.managePosConfig')}>
      <ResponsiveGrid minItem={220} max={4} gap={theme.space.lg}>
        {cards.map(({ screen, words }) => {
          const name = t(`settings.${words}`)
          const description = t(`settings.${words}Desc`)
          return (
            <NavCard key={screen} icon={SETTINGS_ICONS[screen]} title={name} description={description} accessibilityLabel={`${name}. ${description}`} onPress={() => router.navigate(`/main/${screen}` as never)} style={styles.card} />
          )
        })}
      </ResponsiveGrid>
    </AppScreen>
  )
}

const styles = StyleSheet.create({
  card: { flexGrow: 1 }
})
