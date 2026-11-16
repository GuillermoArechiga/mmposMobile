import { Plug as PlugIcon , ChevronRight } from 'lucide-react-native'
import { useRouter } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { Card } from '@/shared/ui/Card'
import { AppScreen } from '@/features/shell/components/AppScreen'
import { StyleSheet, View } from 'react-native'
import { theme } from '@/shared/theme/theme'
import { Text } from '@/shared/ui/Text'
import { COUNTRIES } from '../domain/countries'

/** The web's Integrations page: one card per country (only Mexico has integrations so far). */
export function IntegrationsPage() {
  const { t } = useTranslation('integrations')
  const router = useRouter()
  return (
    <AppScreen icon={PlugIcon} hue="indigo" title={t('title')} subtitle={t('subtitle')} withLocation={false}>
      {COUNTRIES.map((country) => (
        <Card key={country.code} onPress={() => router.navigate(`/manager/integrations/${country.path}` as never)} accessibilityLabel={t(`countries.${country.code}`)}>
          <View style={styles.row}>
            <Text style={styles.flag}>{country.flag}</Text>
            <View style={styles.flex}>
              <Text variant="heading">{t(`countries.${country.code}`)}</Text>
              <Text variant="caption" tone="muted">
                {t(`${country.code}.subtitle`)}
              </Text>
            </View>
            <ChevronRight size={18} color={theme.color.textFaint} />
          </View>
        </Card>
      ))}
    </AppScreen>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.space.lg },
  flex: { flex: 1 },
  flag: { fontSize: 36, lineHeight: 42 }
})
