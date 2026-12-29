// COPY of mmPosApp/src/main/db/ipc/category.ipc.js (npm run engine). Do not edit here.
import { ipcMain } from '../../../../platform/electron.js'
import { CategoryService } from '../services/category.service.js'

const service = new CategoryService()

export function registerCategoryIPC() {
  ipcMain.handle('category:getAll', async (_, params) => {
    try {
      return await service.getAll(params || {})
    } catch (err) {
      console.error('category:getAll error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('category:getById', async (_, id) => {
    try {
      if (!id) throw new Error('Category ID is required')
      return await service.getById(id)
    } catch (err) {
      console.error('category:getById error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('category:create', async (_, payload) => {
    try {
      const input = payload?.input ?? payload
      if (!input?.name) throw new Error('Category name is required')
      return await service.create(input)
    } catch (err) {
      console.error('category:create error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('category:update', async (_, payload) => {
    try {
      const input = payload?.input ?? payload
      if (!input?.id) throw new Error('Category ID is required')
      return await service.update(input)
    } catch (err) {
      console.error('category:update error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('category:delete', async (_, id) => {
    try {
      if (!id) throw new Error('Category ID is required')
      return await service.delete(id)
    } catch (err) {
      console.error('category:delete error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('category:toggle', async (_, payload) => {
    try {
      const { id, enabled } = payload || {}
      if (!id) throw new Error('Category ID is required')
      return await service.toggle({ id, enabled })
    } catch (err) {
      console.error('category:toggle error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('category:upsert', async (_, payload) => {
    try {
      if (!payload?.id) throw new Error('Invalid payload')
      return service.upsert(payload)
    } catch (err) {
      console.error('category:upsert error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('category:bulkUpsert', async (_, list) => {
    try {
      if (!Array.isArray(list)) throw new Error('Invalid payload')
      return service.bulkUpsert(list)
    } catch (err) {
      console.error('category:bulkUpsert error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('category:getUpdatedSince', async (_, since) => {
    try {
      return service.getUpdatedSince(since || '1970-01-01T00:00:00.000Z')
    } catch (err) {
      console.error('category:getUpdatedSince error', err)
      throw new Error(err.message)
    }
  })
}
