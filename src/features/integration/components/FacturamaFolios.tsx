import { useEffect } from 'react'
import { AppState, Linking, StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { ExternalLink, RefreshCw } from 'lucide-react-native'
import { serverText } from '@/i18n/serverText'
import { userMessageKey } from '@/shared/api/errors'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { queryKey } from '@/shared/query/queryState'
import { theme } from '@/shared/theme/theme'
import { Button } from '@/shared/ui/Button'
import { IconButton } from '@/shared/ui/IconButton'
import { LinesSkeleton } from '@/shared/ui/Skeleton'
import { Text } from '@/shared/ui/Text'
import { folioLevel } from '../domain/folios'
import { integrationService } from '../services/integrationService'
import type { FacturamaAccount, FacturamaConnection, FacturamaLinks } from '../schemas'

/**
 * How many "timbres" (invoice folios) the business has left, and the way to buy more. Facturama has no API to sell
 * them: the purchase happens on its site, in the owner's own account, so the balance reloads on coming back here.
 */
export function FacturamaFolios({ connection, links }: { connection: FacturamaConnection; links: FacturamaLinks | null }) {
  const { t } = useTranslation('facturama')
  const { date } = useFormatters()
  const { data: account, error, refetch } = useLiveQuery<FacturamaAccount>({
    cacheKey: queryKey('all', 'facturamaAccount', { connectionId: connection.id }),
    fetcher: () => integrationService.facturamaAccount(connection.id)
  })

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refetch()
    })
    return () => subscription.remove()
  }, [refetch])

  const folios = account?.remainingFolios ?? null
  const level = folioLevel(folios)

  return (
    <View style={styles.box}>
      <View style={styles.row}>
        <View style={styles.flex}>
          <Text variant="label">{t('account.title')}</Text>
          {!account && !error ? <LinesSkeleton lines={2} /> : <Text variant="heading">{folios === null ? t('account.unknown') : t('account.remaining', { count: folios })}</Text>}
          {account?.rfc ? (
            <Text variant="caption" tone="muted">
              {[account.taxName, account.rfc].filter(Boolean).join(' · ')}
            </Text>
          ) : null}
          {account?.expiresAt ? (
            <Text variant="caption" tone="muted">
              {t('account.expires', { date: date(account.expiresAt) })}
            </Text>
          ) : null}
        </View>
        <IconButton icon={RefreshCw} label={t('account.refresh')} onPress={() => void refetch()} />
      </View>
      {error ? (
        <Text variant="caption" tone="error">
          {serverText(error.serverMessage) ?? t(userMessageKey(error))}
        </Text>
      ) : level !== 'ok' ? (
        <Text variant="caption" weight="medium" tone={level === 'empty' ? 'error' : 'default'}>
          {t(`account.${level}`)}
        </Text>
      ) : null}
      {connection.storeUrl ? <Button label={t('account.buy')} iconRight={ExternalLink} onPress={() => void Linking.openURL(connection.storeUrl as string)} /> : null}
      {links ? <Button variant="ghost" size="sm" label={t('account.prices')} iconRight={ExternalLink} onPress={() => void Linking.openURL(links.pricesUrl)} /> : null}
      <Text variant="caption" tone="muted">
        {t('account.buyHint')}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  box: { gap: theme.space.sm, padding: theme.space.lg, borderRadius: theme.radius.box, backgroundColor: theme.color.page },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: theme.space.md },
  flex: { flex: 1, gap: theme.space.xs }
})
