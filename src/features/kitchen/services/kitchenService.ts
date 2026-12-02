import { rpc } from '../../../shared/lan/rpc.ts'
import { kitchenBoardSchema, type KitchenOrder } from '../schemas.ts'

/** The kitchen display reads one thing from the main: the orders still being prepared (`GET /display/kitchen`). */
export const kitchenService = {
  async board(): Promise<KitchenOrder[]> {
    const { orders } = await rpc.get('/display/kitchen', { schema: kitchenBoardSchema })
    return orders
  }
}
