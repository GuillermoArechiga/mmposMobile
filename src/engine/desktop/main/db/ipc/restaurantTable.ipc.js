// COPY of mmPosApp/src/main/db/ipc/restaurantTable.ipc.js (npm run engine). Do not edit here.
import { ipcMain } from '../../../../platform/electron.js'
import { RestaurantTableService } from '../services/restaurantTable.service.js'
import { LocationService } from '../services/location.service.js'

const service = new RestaurantTableService()
const locationService = new LocationService()

export function registerRestaurantTableIPC() {
  ipcMain.handle('table:getAreas', async (_, params) => {
    try {
      return service.getAreas(params)
    } catch (err) {
      console.error('table:getAreas error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('table:getAll', async (_, params) => {
    try {
      return await service.getAll(params)
    } catch (err) {
      console.error('table:getAll error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('table:getById', async (_, id) => {
    try {
      if (!id) throw new Error('Table ID required')
      return await service.getById(id)
    } catch (err) {
      console.error('table:getById error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('table:applyChange', async (_, payload) => {
    try {
      if (!payload?.id) throw new Error('Invalid payload')
      return await service.applyChange(payload)
    } catch (err) {
      console.error('table:applyChange error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('table:createLocal', async (_, payload) => {
    try {
      if (!payload?.id) throw new Error('Invalid payload')
      const locationId = locationService.resolveRequiredId(payload.locationId)
      return await service.createLocal({ ...payload, locationId })
    } catch (err) {
      console.error('table:createLocal error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('table:updateLocal', async (_, payload) => {
    try {
      if (!payload?.id) throw new Error('ID required')
      return await service.updateLocal(payload)
    } catch (err) {
      console.error('table:updateLocal error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('table:toggle', async (_, { id, enabled }) => {
    try {
      if (!id) throw new Error('ID required')
      return await service.toggleLocal({ id, enabled })
    } catch (err) {
      console.error('table:toggle error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('table:getUpdatedSince', async (_, since) => {
    try {
      return service.getUpdatedSince(since || '1970-01-01')
    } catch (err) {
      console.error('table:getUpdatedSince error', err)
      throw new Error(err.message)
    }
  })
}
