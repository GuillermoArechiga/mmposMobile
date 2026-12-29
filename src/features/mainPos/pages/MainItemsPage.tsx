import { ItemsPage } from '@/features/item/pages/ItemsPage'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { queryKey } from '@/shared/query/queryState'
import { useMain } from '../hooks/useMain'
import type { Printer } from '../schemas'
import { printerService } from '../services/printerService'

/** The desktop's Products page, with what only this main knows: whether it is a restaurant, and its printers. */
export function MainItemsPage() {
  const printers = useLiveQuery<Printer[]>({ cacheKey: queryKey('main', 'printers', {}), fetcher: printerService.list })
  return <ItemsPage desktop={{ restaurant: useMain().posType === 'RESTAURANT', printers: printers.data ?? [] }} />
}
