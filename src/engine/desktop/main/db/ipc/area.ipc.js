// COPY of mmPosApp/src/main/db/ipc/area.ipc.js (npm run engine). Do not edit here.
import { answer } from './answer.js'
import { AreaService } from '../services/area.service.js'

const service = new AreaService()

export function registerAreaIPC() {
  answer('area:getAll', (_, params) => service.getAll(params))

  answer('area:getById', (_, id) => {
    if (!id) throw new Error('Area ID required')
    return service.getById(id)
  })

  answer('area:create', (_, payload) => {
    if (!payload?.locationId) throw new Error('locationId required')
    return service.createLocal(payload)
  })

  answer('area:update', (_, payload) => {
    if (!payload?.id) throw new Error('ID required')
    return service.updateLocal(payload)
  })

  answer('area:delete', (_, id) => {
    if (!id) throw new Error('ID required')
    return service.deleteLocal(id)
  })

  answer('area:getUpdatedSince', (_, since) => service.getUpdatedSince(since || '1970-01-01'))
}
