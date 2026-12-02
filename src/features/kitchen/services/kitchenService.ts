import { rpc } from '../../../shared/lan/rpc.ts'
import { boardPath } from '../domain/kitchen.ts'
import { assignAnswerSchema, kitchenBoardSchema, stationsAnswerSchema, type AssignAnswer, type KitchenOrder, type KitchenStation } from '../schemas.ts'

type TakeInput = { orderId: string; stationId: string | null; pin: string }

/**
 * What the kitchen display asks of the main: the board (of one station, or the whole kitchen), the stations to choose
 * from, and taking / letting go of an order. Taking is by the cook's own PIN, which the main checks: the display has no
 * idea who is tapping until it is told.
 */
export const kitchenService = {
  async board(stationId: string | null): Promise<KitchenOrder[]> {
    const { orders } = await rpc.get(boardPath(stationId), { schema: kitchenBoardSchema })
    return orders
  },

  async stations(): Promise<KitchenStation[]> {
    const { stations } = await rpc.get('/kitchen/stations', { schema: stationsAnswerSchema })
    return stations
  },

  assign: (input: TakeInput): Promise<AssignAnswer> => rpc.post('/kitchen/assign', input, { schema: assignAnswerSchema }),

  release: (input: TakeInput): Promise<AssignAnswer> => rpc.post('/kitchen/release', input, { schema: assignAnswerSchema })
}
