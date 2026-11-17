import { History, Package as PackageIcon, ScanBarcode, ShoppingCart, Warehouse as WarehouseIcon } from 'lucide-react-native'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { queryKey } from '@/shared/query/queryState'
import { Tabs } from '@/shared/ui/Tabs'
import { useLocationStore } from '@/features/location/store/useLocationStore'
import { AppScreen } from '@/features/shell/components/AppScreen'
import { MovementList } from '../components/MovementList'
import { RestockPage } from '../components/RestockPage'
import { StockList } from '../components/StockList'
import { inventoryService } from '../services/inventoryService'
import type { StockEntry } from '../schemas'

type Tab = 'stock' | 'restock' | 'movements'

/** The web's Inventory page: stock levels, add stock (batch restock) and the movement history. */
export function InventoryPage() {
  const { t } = useTranslation('inventory')
  const locationId = useLocationStore((s) => s.selectedLocationId)
  const loaded = useLocationStore((s) => s.loaded)
  const router = useRouter()
  const [tab, setTab] = useState<Tab>('stock')

  // One fetch feeds the header count, the stock list and the restock page's "current" figures.
  const stock = useLiveQuery<StockEntry[]>({
    cacheKey: queryKey(locationId ?? 'all', 'stock'),
    fetcher: () => inventoryService.stock(locationId),
    enabled: loaded
  })

  return (
    <AppScreen icon={WarehouseIcon} hue="teal" title={t('pageTitle')} subtitle={t('trackedCount', { count: stock.data?.length ?? 0 })} onRefresh={() => stock.refetch()} actions={[{ label: t('quickInvOpenDirect'), icon: ScanBarcode, onPress: () => router.navigate('/manager/quick-inventory') }]}>
      <Tabs
        tabs={[
          { value: 'stock', label: t('tabStockLevels'), icon: PackageIcon },
          { value: 'restock', label: t('tabAddStock'), icon: ShoppingCart },
          { value: 'movements', label: t('tabMovementHistory'), icon: History }
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'stock' ? <StockList state={stock} onChanged={() => void stock.refetch()} /> : null}
      {tab === 'restock' ? <RestockPage stock={stock.data ?? []} onDone={() => void stock.refetch()} /> : null}
      {tab === 'movements' ? <MovementList /> : null}
    </AppScreen>
  )
}
