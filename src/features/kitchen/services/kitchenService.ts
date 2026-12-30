import { rpc } from '../../../shared/lan/rpc.ts'
import { boardPath, type KitchenStep } from '../domain/kitchen.ts'
import { kitchenBoardSchema, moveAnswerSchema, stationsAnswerSchema, type KitchenOrder, type KitchenStation, type MoveAnswer } from '../schemas.ts'

/** With `itemId` only that product of the order moves, and `quantity` only that many of it. */
type MoveInput = { orderId: string; stationId: string | null; itemId?: string; quantity?: number | null; step: KitchenStep; from: string }

/**
 * What the kitchen display asks of the main: the board (of one station, or the whole kitchen), the stations to choose
 * from, and moving an order along (start, ready, delivered, one step back). No PIN: whoever is at the screen.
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

  /** `from` is the stage the order (or the product) was in on this screen: if another screen moved it meanwhile, nothing changes. */
  move: (input: MoveInput): Promise<MoveAnswer> => rpc.post('/kitchen/progress', input, { schema: moveAnswerSchema })
}
