import { Receipt, Truck } from 'lucide-react-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { queryKey } from '@/shared/query/queryState'
import { theme } from '@/shared/theme/theme'
import { FacturamaSheet } from './FacturamaSheet'
import { RappiSheet } from './RappiSheet'
import { IntegrationCard } from './IntegrationCard'
import { integrationService } from '../services/integrationService'
import type { FacturamaConnection, FacturamaLinks } from '../schemas'

/** Facturama and Rappi, both connected per location; a single Facturama connection also gets an inline switch. */
export function MexicoIntegrations() {
  const { t } = useTranslation('integrations')
  const [open, setOpen] = useState<'facturama' | 'rappi' | null>(null)
  const facturama = useLiveQuery<FacturamaConnection[]>({ cacheKey: queryKey('all', 'facturama'), fetcher: () => integrationService.facturamaConnections() })
  const links = useLiveQuery<FacturamaLinks>({ cacheKey: queryKey('all', 'facturamaLinks'), fetcher: () => integrationService.facturamaLinks() })
  const rappi = useLiveQuery<number>({ cacheKey: queryKey('all', 'rappiCount'), fetcher: () => integrationService.rappiConnectionCount() })

  const connections = facturama.data ?? []
  const connection = connections[0] ?? null
  const several = connections.length > 1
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
    <>
      <IntegrationCard
        icon={Receipt}
        iconColor={theme.color.module.shift.from}
        name={t('facturama.name')}
        description={t('facturama.description')}
        positive={connections.some((c) => c.isActive)}
        statusLabel={several ? t('facturama.connectionsCount', { count: connections.length }) : connection ? (connection.isActive ? t('status.active') : t('status.inactive')) : t('status.notConfigured')}
        toggle={several ? undefined : { value: Boolean(connection?.isActive), onChange: (next) => void toggleFacturama(next) }}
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
      <FacturamaSheet open={open === 'facturama'} connections={connections} links={links.data ?? null} onClose={() => setOpen(null)} onChanged={() => void facturama.refetch()} />
      <RappiSheet open={open === 'rappi'} onClose={() => setOpen(null)} onChanged={() => void rappi.refetch()} />
    </>
  )
}
