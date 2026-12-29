import { Plug as PlugIcon } from 'lucide-react-native'
import { useRouter } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { queryKey } from '@/shared/query/queryState'
import { Button } from '@/shared/ui/Button'
import { Card } from '@/shared/ui/Card'
import { CardGridSkeleton } from '@/shared/ui/Skeleton'
import { ErrorState } from '@/shared/ui/StateViews'
import { Text } from '@/shared/ui/Text'
import { theme } from '@/shared/theme/theme'
import { adminRoute } from '@/shared/navigation/adminRoute'
import { isAnsweredHere } from '@/shared/lan/rpc'
import { StyleSheet, View } from 'react-native'
import { AppScreen } from '@/features/shell/components/AppScreen'
import { MexicoIntegrations } from '../components/MexicoIntegrations'
import { integrationService } from '../services/integrationService'

/**
 * Each business sees the integrations of its own country. The backend decides which (phone prefix or location
 * country); Mexico is the only one with any.
 */
export function IntegrationsPage() {
  const { t } = useTranslation('integrations')
  const router = useRouter()
  const { data: countries, error, refetch } = useLiveQuery<string[]>({ cacheKey: queryKey('all', 'integrationCountries'), fetcher: () => integrationService.countries() })
  const isMexico = countries?.includes('mexico') ?? false

  return (
    <AppScreen icon={PlugIcon} hue="indigo" title={t('title')} subtitle={isMexico ? t('mexico.subtitle') : t('subtitle')} withLocation={false} backTo={isAnsweredHere() ? '/main/settings' : undefined} onRefresh={() => refetch()}>
      {!countries && error ? <ErrorState error={error} onRetry={() => void refetch()} /> : null}
      {!countries && !error ? <CardGridSkeleton count={2} columns={1} /> : null}
      {isMexico ? <MexicoIntegrations /> : null}
      {countries && !isMexico ? (
        <Card>
          <View style={styles.empty}>
            <Text variant="heading">{t('empty.title')}</Text>
            <Text variant="caption" tone="muted">
              {t('empty.body')}
            </Text>
            <Button label={t('empty.action')} onPress={() => router.navigate(adminRoute('/manager/locations') as never)} />
          </View>
        </Card>
      ) : null}
    </AppScreen>
  )
}

const styles = StyleSheet.create({
  empty: { gap: theme.space.md }
})
