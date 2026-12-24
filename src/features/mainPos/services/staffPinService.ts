import { z } from 'zod'
import { rpc } from '../../../shared/lan/rpc.ts'
import { useStaffSession } from '../../../shared/lan/staffSession.ts'
import { unlockSchema } from '../../pos/schemas.ts'

const personSchema = z.object({ id: z.string(), name: z.string(), role: z.string() })
export type Person = z.infer<typeof personSchema>
const staffPinSchema = personSchema.extend({ hasPin: z.boolean(), canSet: z.boolean(), canRemove: z.boolean() })
export type StaffPin = z.infer<typeof staffPinSchema>

const done = { schema: z.unknown() }

/** Staff PINs on this main (engine/pos.js). The desktop is the only other place that sets them. */
export const staffPinService = {
  list: () => rpc.call('staffPin:list', [], { schema: z.array(staffPinSchema) }),
  set: (userId: string, pin: string) => rpc.call('staffPin:set', [{ userId, pin }], done),
  remove: (userId: string) => rpc.call('staffPin:remove', [{ userId }], done),

  /** Who still has the PIN everyone starts with. */
  defaultPinPeople: () => rpc.call('staff:defaultPinPeople', [], { schema: z.array(personSchema) }),
  /** Gives that person their own PIN and unlocks with it. */
  async replaceDefaultPin(userId: string, pin: string) {
    const { session, user } = await rpc.call('staff:replaceDefaultPin', [{ userId, pin }], { schema: unlockSchema })
    useStaffSession.getState().start(session, { ...user, lastName: user.lastName ?? null })
  },
  /** Rejects unless it is an administrator's own PIN. */
  checkAdminPin: (pin: string) => rpc.call('staff:checkAdminPin', [{ pin }], done)
}
