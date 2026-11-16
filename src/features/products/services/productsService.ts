import { rpc } from '../../../shared/lan/rpc.ts'
import {
  movementsSchema,
  productsPageSchema,
  stockSchema,
  type Movement,
  type ProductsPage,
  type StockRow
} from '../schemas.ts'
import { z } from 'zod'
import { MOVEMENT_TYPE, type AdjustKind } from '../domain/stock.ts'

export type ProductStatus = 'active' | 'off' | 'all'
export const PRODUCTS_PAGE_SIZE = 40

export const productsService = {
  getPage: (input: { search: string; status: ProductStatus; locationId: string | null; page?: number }): Promise<ProductsPage> =>
    rpc.call(
      'item:getPage',
      [
        {
          search: input.search,
          status: input.status,
          locationId: input.locationId ?? undefined,
          page: input.page ?? 1,
          pageSize: PRODUCTS_PAGE_SIZE
        }
      ],
      { schema: productsPageSchema }
    ),

  create: (payload: Record<string, unknown>) => rpc.call('item:create', [payload], { schema: z.unknown() }),
  update: (payload: Record<string, unknown>) => rpc.call('item:update', [payload], { schema: z.unknown() }),
  remove: (id: string) => rpc.call('item:delete', [id], { schema: z.unknown() }),

  updateThresholds: (input: { inventoryItemId: string; minStock: number | null; maxStock: number | null }) =>
    rpc.call('inventory:updateThresholds', [input], { schema: z.unknown() }),

  getStock: (locationId: string): Promise<StockRow[]> =>
    rpc.call('inventory:getStock', [{ locationId }], { schema: stockSchema }),

  getMovements: async (locationId: string, row: Pick<StockRow, 'itemId' | 'variationId'>): Promise<Movement[]> =>
    (
      await rpc.call(
        'inventory:listMovements',
        [{ locationId, itemId: row.itemId, variationId: row.variationId ?? undefined, limit: 8 }],
        { schema: movementsSchema }
      )
    ).movements,

  adjust: (input: {
    locationId: string
    row: Pick<StockRow, 'itemId' | 'variationId'>
    kind: AdjustKind
    /** Signed quantity from computeAdjustment (waste is negative). */
    delta: number
    reason: string | null
    userId: string | null
  }): Promise<unknown> =>
    rpc.call(
      'inventory:adjust',
      [
        {
          itemId: input.row.itemId,
          variationId: input.row.variationId ?? undefined,
          locationId: input.locationId,
          type: MOVEMENT_TYPE[input.kind],
          quantity: input.delta,
          reason: input.reason ?? undefined,
          userId: input.userId ?? undefined
        }
      ],
      { schema: z.unknown() }
    )
}
