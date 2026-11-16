import { z } from 'zod'
import { rpc } from '../../../shared/lan/rpc.ts'
import { locationDetailsSchema, type LocationDetail } from '../schemas.ts'

export const locationsService = {
  getAll: (): Promise<LocationDetail[]> => rpc.call('location:getAll', [{}], { schema: locationDetailsSchema }),
  create: (payload: Record<string, unknown>) => rpc.call('location:createLocal', [payload], { schema: z.unknown() }),
  update: (payload: Record<string, unknown>) => rpc.call('location:updateLocal', [payload], { schema: z.unknown() }),
  setActive: (id: string, enabled: boolean) => rpc.call('location:toggle', [{ id, enabled }], { schema: z.unknown() })
}
