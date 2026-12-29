import { useTranslation } from 'react-i18next'
import { ScanBarcode } from 'lucide-react-native'
import { Alert } from '@/shared/ui/Alert'
import { adminRoute } from '@/shared/navigation/adminRoute'
import { itemService } from '@/features/item/services/itemService'
import { useEffectiveLocationId, useLocationStore } from '@/features/location/store/useLocationStore'
import { AppScreen } from '@/features/shell/components/AppScreen'
import { useQuickInventory } from '../components/useQuickInventory'
import { planQuickSave, type QuickSaveInput } from '../domain/quickInventory'
import { restockEntries } from '../domain/restock'
import { inventoryService } from '../services/inventoryService'

/** The manager's quick inventory, on the cloud (D18). */
export function QuickInventoryPage() {
  const { t } = useTranslation('inventory')
  const loaded = useLocationStore((s) => s.loaded)
  // One active location is the common case: nothing to pick. Several: the scope bar under the header chooses one.
  const locationId = useEffectiveLocationId('inventory')

  const quick = useQuickInventory({
    scope: 'cloud',
    locationId,
    search: async (query) => restockEntries(await itemService.list({ search: query })),
    currentStock: async (entry) => (await inventoryService.stockForItem({ locationId, itemId: entry.itemId, variationId: entry.variationId }))?.quantity ?? null,
    save: (input) => saveToCloud(locationId, input)
  })

  return (
    <AppScreen location="inventory" icon={ScanBarcode} hue="teal" title={t('quickAddTitle')} subtitle={t('quickAddSubtitle')} backTo={adminRoute('/manager/inventory')} onRefresh={quick.refresh}>
      {loaded && locationId === null ? <Alert kind="warning" message={t('quickAddNoLocation')} /> : null}
      {quick.content}
    </AppScreen>
  )
}

async function saveToCloud(locationId: string | null, { entry, mode, amount, current, cost, reason, confirmation }: QuickSaveInput) {
  const plan = confirmation?.stockSaved ? ({ kind: 'none' } as const) : planQuickSave({ mode, amount, current })
  if (!locationId || plan.kind === 'invalid') return { changed: false }
  const target = { locationId, itemId: entry.itemId, variationId: entry.variationId }
  if (plan.kind === 'restock') {
    await inventoryService.batchRestock({ locationId, items: [{ itemId: entry.itemId, variationId: entry.variationId, quantity: plan.quantity, movementDate: null }], reason, requestId: confirmation?.requestId })
  } else if (plan.kind === 'adjust') {
    await inventoryService.adjust({ ...target, type: 'ADJUSTMENT', quantity: plan.quantity, reason, requestId: confirmation?.requestId })
  } else if (plan.kind === 'init') {
    await inventoryService.init({ ...target, quantity: plan.quantity, minStock: null, maxStock: null })
  }
  if (confirmation) confirmation.stockSaved = true
  if (cost !== null) {
    if (entry.variationId) await itemService.updateVariation({ id: entry.variationId, cost })
    else await itemService.update({ id: entry.itemId, cost })
  }
  return { changed: plan.kind !== 'none' || cost !== null }
}
