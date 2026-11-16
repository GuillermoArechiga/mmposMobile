import { z } from 'zod'
import { rpc } from '../../../shared/lan/rpc.ts'
import { categoriesSchema, type Category } from '../schemas.ts'

const anything = z.unknown()

export const categoriesService = {
  getAll: (): Promise<Category[]> => rpc.call('category:getAll', [], { schema: categoriesSchema }),
  create: (name: string) => rpc.call('category:create', [{ name }], { schema: anything }),
  rename: (id: string, name: string) => rpc.call('category:update', [{ id, name }], { schema: anything }),
  setActive: (id: string, enabled: boolean) => rpc.call('category:toggle', [{ id, enabled }], { schema: anything }),
  remove: (id: string) => rpc.call('category:delete', [id], { schema: anything })
}
