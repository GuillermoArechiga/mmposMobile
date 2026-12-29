import { PackagePlus } from 'lucide-react-native'
import { DesktopRestock } from '@/features/inventory/components/DesktopRestock'
import { useInventoryText } from '@/features/inventory/hooks/useInventoryText'
import type { StockCount } from '@/features/inventory/hooks/useRestock'
import { DesktopInventoryPage } from '@/features/inventory/pages/DesktopInventoryPage'
import { mainInventoryService } from '@/features/inventory/services/mainInventoryService'
import { AppScreen } from '@/features/shell/components/AppScreen'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { queryKey } from '@/shared/query/queryState'
import { useMain } from '../hooks/useMain'

export function MainInventoryPage() {
  return <DesktopInventoryPage locationId={useMain().locationId} />
}

/** The desktop's ReceiveStock.jsx: goods that arrived, for whoever may receive them without being an administrator. */
export function ReceivePage() {
  const { t } = useInventoryText()
  const { locationId } = useMain()
  const stock = useLiveQuery<StockCount[]>({ cacheKey: queryKey('main', 'receiveStock'), fetcher: () => mainInventoryService.stock(locationId) })
  return (
    <AppScreen icon={PackagePlus} hue="teal" title={t('receiveTitle')} subtitle={t('receiveSubtitle')} onRefresh={() => stock.refetch()}>
      <DesktopRestock receiveOnly stock={stock.data ?? []} locationId={locationId} onDone={() => void stock.refetch()} />
    </AppScreen>
  )
}
