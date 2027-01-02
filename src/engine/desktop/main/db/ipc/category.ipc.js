// COPY of mmPosApp/src/main/db/ipc/category.ipc.js (npm run engine). Do not edit here.
import { answer } from './answer.js'
import { CategoryService } from '../services/category.service.js'

const service = new CategoryService()

export function registerCategoryIPC() {
  answer('category:getAll', (_, params) => service.getAll(params || {}))

  answer('category:getById', async (_, id) => {
    if (!id) throw new Error('Category ID is required')
    return await service.getById(id)
  })

  answer('category:create', async (_, payload) => {
    const input = payload?.input ?? payload
    if (!input?.name) throw new Error('Category name is required')
    return await service.create(input)
  })

  answer('category:update', async (_, payload) => {
    const input = payload?.input ?? payload
    if (!input?.id) throw new Error('Category ID is required')
    return await service.update(input)
  })

  answer('category:delete', async (_, id) => {
    if (!id) throw new Error('Category ID is required')
    return await service.delete(id)
  })

  answer('category:toggle', async (_, payload) => {
    const { id, enabled } = payload || {}
    if (!id) throw new Error('Category ID is required')
    return await service.toggle({ id, enabled })
  })

  answer('category:upsert', (_, payload) => {
    if (!payload?.id) throw new Error('Invalid payload')
    return service.upsert(payload)
  })

  answer('category:bulkUpsert', (_, list) => {
    if (!Array.isArray(list)) throw new Error('Invalid payload')
    return service.bulkUpsert(list)
  })

  answer('category:getUpdatedSince', (_, since) =>
    service.getUpdatedSince(since || '1970-01-01T00:00:00.000Z')
  )
}
