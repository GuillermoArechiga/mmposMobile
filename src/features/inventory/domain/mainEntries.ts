import { restockEntries, type RestockEntry } from './restock.ts'

type MainItem = Parameters<typeof restockEntries>[0][number] & { categoryName?: string | null; trackInventory: boolean }

/**
 * The sellable units in the main's product search. A product whose inventory switch is off can still be counted, but
 * selling it takes nothing from that count: its entries say so.
 */
export function toMainEntries(items: readonly MainItem[]): RestockEntry[] {
  const byId = new Map(items.map((item) => [item.id, item]))
  return restockEntries(items, (id) => byId.get(id)?.categoryName ?? null).map((entry) => ({ ...entry, untracked: byId.get(entry.itemId)?.trackInventory === false }))
}
