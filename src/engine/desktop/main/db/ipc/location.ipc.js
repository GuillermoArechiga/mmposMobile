// COPY of mmPosApp/src/main/db/ipc/location.ipc.js (npm run engine). Do not edit here.
import { ipcMain } from '../../../../platform/electron.js'
import { LocationService } from '../services/location.service.js'

const service = new LocationService()

export function registerLocationIPC() {
  ipcMain.handle('location:getAll', async (_, params) => {
    try {
      return await service.getAll(params)
    } catch (err) {
      console.error('location:getAll error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('location:getById', async (_, id) => {
    try {
      if (!id) throw new Error('ID required')
      return await service.getById(id)
    } catch (err) {
      console.error('location:getById error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('location:upsert', async (_, payload) => {
    try {
      if (!payload?.id) throw new Error('Invalid payload')
      return await service.upsert(payload)
    } catch (err) {
      console.error('location:upsert error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('location:createLocal', async (_, payload) => {
    try {
      return await service.createLocal(payload)
    } catch (err) {
      console.error('location:createLocal error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('location:bulkUpsert', async (_, list) => {
    try {
      if (!Array.isArray(list)) {
        throw new Error('Invalid payload')
      }

      return service.bulkUpsert(list)
    } catch (err) {
      console.error('location:bulkUpsert error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('location:updateLocal', async (_, data) => {
    try {
      if (!data?.id) throw new Error('ID required')
      return await service.updateLocal(data)
    } catch (err) {
      console.error('location:updateLocal error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('location:toggle', async (_, { id, enabled }) => {
    try {
      if (!id) throw new Error('ID required')
      return await service.toggleLocal({ id, enabled })
    } catch (err) {
      console.error('location:toggle error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('location:getUpdatedSince', async (_, since) => {
    try {
      return service.getUpdatedSince(since || '1970-01-01')
    } catch (err) {
      console.error('location:getUpdatedSince error', err)
      throw new Error(err.message)
    }
  })
}
