import { z } from 'zod'
import { rpc } from '../../../shared/lan/rpc.ts'

const done = { schema: z.unknown() }

/** What someone unlocks the till with, set by an administrator in their form in Users (engine/admin.js). */
export const userAccessService = {
  setPin: (userId: string, pin: string) => rpc.call('admin:setPin', [{ userId, pin }], done),
  setRfid: (userId: string, rfidCode: string) => rpc.call('admin:setRfid', [{ userId, rfidCode }], done),
  removeRfid: (userId: string) => rpc.call('admin:removeRfid', [{ userId }], done)
}
