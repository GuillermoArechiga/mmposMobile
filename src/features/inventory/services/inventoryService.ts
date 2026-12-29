import { AppError } from '../../../shared/api/errors.ts'
import { gql } from '../../../shared/api/gql.ts'
import {
  adjustResponseSchema,
  batchRestockResponseSchema,
  initResponseSchema,
  movementsResponseSchema,
  stockResponseSchema,
  thresholdsResponseSchema,
  type Movement,
  type StockEntry
} from '../schemas.ts'

const STOCK_FIELDS = `id businessId locationId itemId variationId variationName quantity minStock maxStock avgCost lastCost cost price createdAt updatedAt itemName itemActive soldByWeight categoryId categoryName`
const MOVEMENT_FIELDS = `id businessId locationId itemId variationId variationName type quantity previousQuantity newQuantity reason referenceId createdById createdByName createdAt updatedAt itemName`

const STOCK = `query InventoryStock($locationId: ID) { inventoryStock(locationId: $locationId) { ${STOCK_FIELDS} } }`
const MOVEMENTS = `
  query InventoryMovements($locationId: ID, $itemId: ID, $type: InventoryMovementType, $limit: Int, $offset: Int) {
    inventoryMovements(locationId: $locationId, itemId: $itemId, type: $type, limit: $limit, offset: $offset) { total movements { ${MOVEMENT_FIELDS} } }
  }
`
const ADJUST = `mutation AdjustInventory($input: AdjustInventoryInput!) { adjustInventory(input: $input) { success message movement { ${MOVEMENT_FIELDS} } } }`
const BATCH = `mutation BatchRestockInventory($input: BatchRestockInput!) { batchRestockInventory(input: $input) { success message count } }`
const INIT = `mutation InitInventoryItem($input: InitInventoryInput!) { initInventoryItem(input: $input) { success message entry { ${STOCK_FIELDS} } } }`
const THRESHOLDS = `mutation UpdateInventoryThresholds($input: UpdateInventoryThresholdsInput!) { updateInventoryThresholds(input: $input) { success message entry { ${STOCK_FIELDS} } } }`

function ensure(result: { success: boolean; message: string | null }): void {
  if (!result.success) throw new AppError('VALIDATION', result.message ?? 'failed', result.message ?? 'failed')
}

export const inventoryService = {
  async stock(locationId: string | null): Promise<StockEntry[]> {
    return (await gql.request(STOCK, { locationId }, { schema: stockResponseSchema })).inventoryStock
  },

  /** This item/variation's row at a location (null when it is not tracked there yet). */
  async stockForItem(input: { locationId: string | null; itemId: string; variationId: string | null }): Promise<StockEntry | null> {
    const all = await inventoryService.stock(input.locationId)
    return all.find((r) => r.itemId === input.itemId && (r.variationId ?? null) === (input.variationId ?? null)) ?? null
  },

  async movements(input: { locationId: string | null; type: string | null; offset: number; limit: number }): Promise<{ total: number; movements: Movement[] }> {
    const r = await gql.request(MOVEMENTS, { locationId: input.locationId, type: input.type, limit: input.limit, offset: input.offset }, { schema: movementsResponseSchema })
    return r.inventoryMovements
  },

  async adjust(input: { locationId: string; itemId: string; variationId: string | null; type: string; quantity: number; reason: string | null; requestId?: string; /** Of the count this comes from: a main POS refuses it (STOCK_CHANGED) when stock moved since. */ expectedVersion?: number }): Promise<void> {
    ensure((await gql.request(ADJUST, { input: { ...input, movementDate: null } }, { schema: adjustResponseSchema })).adjustInventory)
  },

  async batchRestock(input: { locationId: string; items: { itemId: string; variationId: string | null; quantity: number; movementDate: string | null }[]; reason: string | null; requestId?: string }): Promise<number> {
    const r = (await gql.request(BATCH, { input }, { schema: batchRestockResponseSchema })).batchRestockInventory
    ensure(r)
    return r.count
  },

  async init(input: { locationId: string; itemId: string; variationId: string | null; quantity: number; minStock: number | null; maxStock: number | null }): Promise<void> {
    ensure((await gql.request(INIT, { input }, { schema: initResponseSchema })).initInventoryItem)
  },

  async updateThresholds(input: { inventoryItemId: string; minStock: number | null; maxStock: number | null }): Promise<void> {
    ensure((await gql.request(THRESHOLDS, { input }, { schema: thresholdsResponseSchema })).updateInventoryThresholds)
  }
}
