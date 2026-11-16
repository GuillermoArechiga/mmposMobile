import { z } from 'zod'
import { rpc } from '../../../shared/lan/rpc.ts'
import { teamSchema, type TeamMember } from '../schemas.ts'

const anything = z.unknown()

export const teamService = {
  getAll: (): Promise<TeamMember[]> => rpc.call('user:getAll', [{}], { schema: teamSchema }),
  update: (input: Record<string, unknown>) => rpc.call('user:updateLocal', [{ input }], { schema: anything }),
  setActive: (id: string, active: boolean) =>
    rpc.call('user:updateLocal', [{ input: { id, isActive: active ? 1 : 0 } }], { schema: anything }),
  setPin: (userId: string, pin: string) => rpc.call('user:setPin', [{ userId, pin }], { schema: anything }),
  clearPin: (userId: string) => rpc.call('user:clearPin', [userId], { schema: anything }),
  remove: (id: string) => rpc.call('user:softDelete', [{ id }], { schema: anything })
}
