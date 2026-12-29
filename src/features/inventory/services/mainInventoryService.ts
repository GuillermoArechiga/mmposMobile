import { z } from 'zod'
import { list } from '../../../shared/api/schema.ts'
import { rpc } from '../../../shared/lan/rpc.ts'
import type { QuickSaveInput } from '../domain/quickInventory.ts'
import type { RestockEntry } from '../domain/restock.ts'
import { toMainEntries } from '../domain/mainEntries.ts'
import { mainItemSchema, mainStockListSchema, mainStockSchema, quickSaveSchema } from '../schemas.ts'

/**
 * Quick inventory against the main device (the LAN inventory mode, D29). The main fixes who is saving and at which
 * location; the phone only says what and how much.
 */
export const mainInventoryService = {
  async search(query: string): Promise<RestockEntry[]> {
    return toMainEntries(await rpc.call('item:searchMenu', [{ search: query }], { schema: list(mainItemSchema) }))
  },

  async currentStock(entry: RestockEntry): Promise<number | null> {
    const row = await rpc.call('inventory:getStockForItem', [{ itemId: entry.itemId, variationId: entry.variationId }], { schema: mainStockSchema })
    return row?.quantity ?? null
  },

  stock: (locationId: string) => rpc.call('inventory:getStock', [{ locationId }], { schema: mainStockListSchema }),

  /** Goods that arrived, on the main itself: it only adds (engine/pos.js MAIN_CALLS). */
  receive: (items: readonly { itemId: string; variationId: string | null; quantity: number }[], note: string | null) => rpc.call('stock:receive', [{ items, note }], { schema: list(z.unknown()) }),

  /** These rows on the receipt printer, and as a spreadsheet: only an administrator on the main (ADMIN_CALLS). */
  printStock: (ids: readonly string[]) => rpc.call('admin:printStock', [{ ids }], { schema: z.unknown() }),
  stockSheet: (ids: readonly string[]) => rpc.call('admin:stockSheet', [{ ids }], { schema: z.instanceof(Uint8Array) }),

  /** "adjust" sends the number counted: the main works out the difference from its count at that moment. */
  async save({ entry, mode, amount, cost, reason }: QuickSaveInput): Promise<{ changed: boolean }> {
    return rpc.call('inventory:quickSave', [{ itemId: entry.itemId, variationId: entry.variationId, mode: mode === 'add' ? 'add' : 'set', quantity: amount, cost, reason }], { schema: quickSaveSchema })
  }
}
