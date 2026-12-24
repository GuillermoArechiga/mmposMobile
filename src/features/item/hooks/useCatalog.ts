import { useEffect, useState } from 'react'
import { itemService } from '../services/itemService'
import type { Item } from '../schemas'

/**
 * Every product of the business, read once when a form opens, so a SKU or barcode that is already taken can be
 * flagged while it is typed. A failed read is not a reason to block: the server checks again on save.
 */
export function useCatalog(): Item[] {
  const [items, setItems] = useState<Item[]>([])
  useEffect(() => {
    let live = true
    itemService
      .list()
      .then((all) => {
        if (live) setItems(all)
      })
      .catch(() => undefined)
    return () => {
      live = false
    }
  }, [])
  return items
}
