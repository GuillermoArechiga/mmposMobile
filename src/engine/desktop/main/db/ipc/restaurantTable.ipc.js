// COPY of mmPosApp/src/main/db/ipc/restaurantTable.ipc.js (npm run engine). Do not edit here.
import { answer } from './answer.js'
import { RestaurantTableService } from '../services/restaurantTable.service.js'
import { LocationService } from '../services/location.service.js'

const service = new RestaurantTableService()
const locationService = new LocationService()

export function registerRestaurantTableIPC() {
  answer('table:getAreas', (_, params) => service.getAreas(params))

  answer('table:getAll', (_, params) => service.getAll(params))

  answer('table:getById', async (_, id) => {
    if (!id) throw new Error('Table ID required')
    return await service.getById(id)
  })

  answer('table:applyChange', async (_, payload) => {
    if (!payload?.id) throw new Error('Invalid payload')
    return await service.applyChange(payload)
  })

  answer('table:createLocal', async (_, payload) => {
    if (!payload?.id) throw new Error('Invalid payload')
    const locationId = locationService.resolveRequiredId(payload.locationId)
    return await service.createLocal({ ...payload, locationId })
  })

  answer('table:updateLocal', async (_, payload) => {
    if (!payload?.id) throw new Error('ID required')
    return await service.updateLocal(payload)
  })

  answer('table:toggle', async (_, { id, enabled }) => {
    if (!id) throw new Error('ID required')
    return await service.toggleLocal({ id, enabled })
  })

  answer('table:getUpdatedSince', (_, since) => service.getUpdatedSince(since || '1970-01-01'))
}
