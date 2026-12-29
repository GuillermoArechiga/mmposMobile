import { StyleSheet, View } from 'react-native'
import { useRouter } from 'expo-router'
import { Settings } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { FEATURES } from '@/shared/config/features'
import { theme } from '@/shared/theme/theme'
import { Card } from '@/shared/ui/Card'
import { ResponsiveGrid } from '@/shared/ui/ResponsiveGrid'
import { Text } from '@/shared/ui/Text'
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
    <AppScreen icon={Settings} hue="orange" title={t('settings.title')} subtitle={t('settings.managePosConfig')} withLocation={false}>
      <ResponsiveGrid minItem={220} max={4} gap={theme.space.lg}>
        {cards.map(({ screen, words }) => {
          const Icon = SETTINGS_ICONS[screen]
          const name = t(`settings.${words}`)
          const description = t(`settings.${words}Desc`)
          return (
            <Card key={screen} onPress={() => router.navigate(`/main/${screen}` as never)} accessibilityLabel={`${name}. ${description}`} style={styles.card}>
              <View style={styles.icon}>
                <Icon size={24} color={theme.color.primary} />
              </View>
              <View style={styles.words}>
                <Text weight="semibold">{name}</Text>
                <Text variant="caption" tone="subtle">
                  {description}
                </Text>
              </View>
            </Card>
          )
        })}
      </ResponsiveGrid>
    </AppScreen>
  )
}

const styles = StyleSheet.create({
  card: {
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space.lg,
    borderRadius: theme.radius.hero
  },
  icon: {
    width: 48,
    height: 48,
    borderRadius: theme.radius.card,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.color.primaryTint
  },
  words: { flex: 1, gap: theme.space.xs }
})
