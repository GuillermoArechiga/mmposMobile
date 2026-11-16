import { rpc } from '../../../shared/lan/rpc.ts'
import { ordersPageSchema, type OrdersPage } from '../schemas.ts'
import type { Period } from '../../today/domain/periods.ts'

export const ORDERS_PAGE_SIZE = 30

export const ordersService = {
  getPage: (period: Period, locationId: string | null, page = 1): Promise<OrdersPage> =>
    rpc.call(
      'report:getOrders',
      [{ preset: period, locationId: locationId ?? undefined, page, pageSize: ORDERS_PAGE_SIZE }],
      { schema: ordersPageSchema }
    )
}
