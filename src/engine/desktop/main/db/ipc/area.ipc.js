// COPY of mmPosApp/src/main/db/ipc/area.ipc.js (npm run engine). Do not edit here.
import { ipcMain } from '../../../../platform/electron.js'
import { AreaService } from '../services/area.service.js'

const service = new AreaService()

export function registerAreaIPC() {
  ipcMain.handle('area:getAll', async (_, params) => {
    try {
      return service.getAll(params)
    } catch (err) {
      console.error('area:getAll error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('area:getById', async (_, id) => {
    try {
      if (!id) throw new Error('Area ID required')
      return service.getById(id)
    } catch (err) {
      console.error('area:getById error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('area:create', async (_, payload) => {
    try {
      if (!payload?.locationId) throw new Error('locationId required')
      return service.createLocal(payload)
    } catch (err) {
      console.error('area:create error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('area:update', async (_, payload) => {
    try {
      if (!payload?.id) throw new Error('ID required')
      return service.updateLocal(payload)
    } catch (err) {
      console.error('area:update error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('area:delete', async (_, id) => {
    try {
      if (!id) throw new Error('ID required')
      return service.deleteLocal(id)
    } catch (err) {
      console.error('area:delete error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('area:getUpdatedSince', async (_, since) => {
    try {
      return service.getUpdatedSince(since || '1970-01-01')
    } catch (err) {
      console.error('area:getUpdatedSince error', err)
      throw new Error(err.message)
    }
  })
}
