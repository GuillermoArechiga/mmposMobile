import { useState } from 'react'
import { History, Package, ShoppingCart, Warehouse } from 'lucide-react-native'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { queryKey } from '@/shared/query/queryState'
import { Tabs } from '@/shared/ui/Tabs'
import { AppScreen } from '@/features/shell/components/AppScreen'
import { DesktopMovements } from '../components/DesktopMovements'
import { DesktopRestock } from '../components/DesktopRestock'
import { DesktopStock } from '../components/DesktopStock'
import { useInventoryText } from '../hooks/useInventoryText'
import type { StockEntry } from '../schemas'
import { inventoryService } from '../services/inventoryService'

/** The desktop's Inventory.jsx, for a main POS: stock levels, add stock and the movement history of its location. */
export function DesktopInventoryPage({ locationId }: { locationId: string }) {
  const { t } = useInventoryText()
  const [tab, setTab] = useState<'stock' | 'restock' | 'movements'>('stock')
  const stock = useLiveQuery<StockEntry[]>({ cacheKey: queryKey('main', 'stock'), fetcher: () => inventoryService.stock(locationId) })
  return (
    <AppScreen icon={Warehouse} hue="teal" title={t('pageTitle')} onRefresh={() => stock.refetch()}>
      <Tabs
        tabs={[
          { value: 'stock', label: t('tabStockLevels'), icon: Package },
          { value: 'restock', label: t('tabAddStock'), icon: ShoppingCart },
          { value: 'movements', label: t('tabMovementHistory'), icon: History }
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'stock' ? <DesktopStock state={stock} /> : null}
      {tab === 'restock' ? <DesktopRestock stock={stock.data ?? []} locationId={locationId} onDone={() => void stock.refetch()} /> : null}
      {tab === 'movements' ? <DesktopMovements /> : null}
    </AppScreen>
  )
}
