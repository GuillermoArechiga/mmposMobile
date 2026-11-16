import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { Receipt, Truck } from 'lucide-react-native'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { queryKey } from '@/shared/query/queryState'
import { Text } from '@/shared/ui/Text'
import { SheetModal } from '@/shared/ui/SheetModal'
import { theme } from '@/shared/theme/theme'
import { AppScreen } from '@/features/shell/components/AppScreen'
import { FacturamaSheet } from '../components/FacturamaSheet'
import { IntegrationCard } from '../components/IntegrationCard'
import { integrationService } from '../services/integrationService'
import type { FacturamaConnection } from '../schemas'

/** Mexico: Facturama (one account for the whole business, with an inline switch) and Rappi (one connection per location). */
export function MexicoIntegrationsPage() {
  const { t } = useTranslation('integrations')
  const { t: tNav } = useTranslation('nav')
  const [open, setOpen] = useState<'facturama' | 'rappi' | null>(null)
  const facturama = useLiveQuery<FacturamaConnection[]>({ cacheKey: queryKey('all', 'facturama'), fetcher: () => integrationService.facturamaConnections() })
  const rappi = useLiveQuery<number>({ cacheKey: queryKey('all', 'rappiCount'), fetcher: () => integrationService.rappiConnectionCount() })

  const connection = facturama.data?.[0] ?? null
  const rappiCount = rappi.data ?? 0

  async function toggleFacturama(next: boolean) {
    if (!connection) return setOpen('facturama')
    try {
      await integrationService.setFacturamaActive(connection.id, next)
      await facturama.refetch()
    } catch {
      /* the next load shows the real state */
    }
  }

  return (
    <AppScreen title={t('countries.mexico')} subtitle={t('mexico.subtitle')} withLocation={false} backTo="/manager/integrations" refreshing={facturama.refreshing} onRefresh={() => { void facturama.refetch(); void rappi.refetch() }}>
      <IntegrationCard
        icon={Receipt}
        iconColor={theme.color.module.shift.from}
        name={t('facturama.name')}
        description={t('facturama.description')}
        positive={Boolean(connection?.isActive)}
        statusLabel={connection ? (connection.isActive ? t('status.active') : t('status.inactive')) : t('status.notConfigured')}
        toggle={{ value: Boolean(connection?.isActive), onChange: (next) => void toggleFacturama(next) }}
        onPress={() => setOpen('facturama')}
      />
      <IntegrationCard
        icon={Truck}
        iconColor={theme.color.module.inventory.from}
        name={t('rappi.name')}
        description={t('rappi.description')}
        positive={rappiCount > 0}
        statusLabel={rappiCount > 0 ? t('rappi.connectionsCount', { count: rappiCount }) : t('status.notConfigured')}
        onPress={() => setOpen('rappi')}
      />
      <FacturamaSheet open={open === 'facturama'} connection={connection} onClose={() => setOpen(null)} onChanged={() => void facturama.refetch()} />
      <SheetModal visible={open === 'rappi'} title={t('rappi.name')} onClose={() => setOpen(null)}>
        <View style={styles.soon}>
          <Text variant="heading">{tNav('comingSoon')}</Text>
          <Text tone="secondary">{tNav('comingSoonBody')}</Text>
        </View>
      </SheetModal>
    </AppScreen>
  )
}

const styles = StyleSheet.create({ soon: { gap: theme.space.sm } })
