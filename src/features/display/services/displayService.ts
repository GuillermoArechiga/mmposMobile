import { rpc } from '../../../shared/lan/rpc.ts'
import { customerAnswerSchema, type CustomerSnapshot } from '../schemas.ts'

/** The customer screen reads one thing from the main: what the customer-facing screen shows now (`GET /display/customer`). */
export const displayService = {
  async customer(): Promise<CustomerSnapshot | null> {
    const { snapshot } = await rpc.get('/display/customer', { schema: customerAnswerSchema })
    return snapshot ?? null
  }
}
