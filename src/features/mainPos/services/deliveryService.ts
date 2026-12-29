import { z } from 'zod'
import { list, str } from '../../../shared/api/schema.ts'
import { rpc } from '../../../shared/lan/rpc.ts'
import { deliveryOrderSchema, unlinkedItemSchema } from '../schemas.ts'

/** The delivery platforms' orders on this device as a main (engine/pos.js). Answering needs internet. */
export const deliveryService = {
  orders: () => rpc.call('delivery:orders', [], { schema: list(deliveryOrderSchema) }),
  canceled: (ids: string[]) => rpc.call('delivery:canceled', [ids], { schema: z.array(str) }),
  unlinked: () => rpc.call('delivery:unlinked', [], { schema: list(unlinkedItemSchema) }),
  accept: async (orderId: string) => void (await rpc.call('delivery:accept', [orderId])),
  reject: async (orderId: string, reason: 'CANNOT_PREPARE' | 'CLOSED') => void (await rpc.call('delivery:reject', [{ orderId, reason }])),
  link: async (input: { id: string; itemId: string; variationId: string | null }) => void (await rpc.call('delivery:link', [input]))
}
