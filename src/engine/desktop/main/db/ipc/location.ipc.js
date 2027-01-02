// COPY of mmPosApp/src/main/db/ipc/location.ipc.js (npm run engine). Do not edit here.
import { answer } from './answer.js'
import { LocationService } from '../services/location.service.js'

const service = new LocationService()

export function registerLocationIPC() {
  answer('location:getAll', (_, params) => service.getAll(params))

  answer('location:getById', async (_, id) => {
    if (!id) throw new Error('ID required')
    return await service.getById(id)
  })

  answer('location:upsert', async (_, payload) => {
    if (!payload?.id) throw new Error('Invalid payload')
    return await service.upsert(payload)
  })

  answer('location:createLocal', (_, payload) => service.createLocal(payload))

  answer('location:bulkUpsert', (_, list) => {
    if (!Array.isArray(list)) {
      throw new Error('Invalid payload')
    }

    return service.bulkUpsert(list)
  })

  answer('location:updateLocal', async (_, data) => {
    if (!data?.id) throw new Error('ID required')
    return await service.updateLocal(data)
  })

  answer('location:toggle', async (_, { id, enabled }) => {
    if (!id) throw new Error('ID required')
    return await service.toggleLocal({ id, enabled })
  })

  answer('location:getUpdatedSince', (_, since) => service.getUpdatedSince(since || '1970-01-01'))
}
