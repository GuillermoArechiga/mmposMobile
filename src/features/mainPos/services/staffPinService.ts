import { z } from 'zod'
import { rpc } from '../../../shared/lan/rpc.ts'
import { personSchema } from '../../pos/schemas.ts'

const staffPinSchema = personSchema.extend({ hasPin: z.boolean(), canSet: z.boolean(), canRemove: z.boolean() })
export type StaffPin = z.infer<typeof staffPinSchema>

const done = { schema: z.unknown() }

/** Staff PINs on this main (engine/pos.js). The desktop is the only other place that sets them. */
export const staffPinService = {
  list: () => rpc.call('staffPin:list', [], { schema: z.array(staffPinSchema) }),
  set: (userId: string, pin: string) => rpc.call('staffPin:set', [{ userId, pin }], done),
  remove: (userId: string) => rpc.call('staffPin:remove', [{ userId }], done),

  /** Rejects unless it is an administrator's own PIN. */
  checkAdminPin: (pin: string) => rpc.call('staff:checkAdminPin', [{ pin }], done)
}
