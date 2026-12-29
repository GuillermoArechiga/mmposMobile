// COPY of mmPosApp/src/main/db/ipc/subscription.ipc.js (npm run engine). Do not edit here.
import { ipcMain } from '../../../../platform/electron.js'
import { SubscriptionService } from '../services/subscription.service.js'

const service = new SubscriptionService()

export function registerSubscriptionIPC() {
  ipcMain.handle('subscription:getAll', async () => {
    try {
      return await service.getAll()
    } catch (err) {
      console.error('subscription:getAll error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('subscription:getById', async (_, id) => {
    try {
      if (!id) throw new Error('Subscription ID required')
      return await service.getById(id)
    } catch (err) {
      console.error('subscription:getById error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('subscription:getActive', async (_, params) => {
    try {
      const { businessId } = params || {}
      // When businessId is provided, return a computed status object (isActive, daysLeft, etc.)
      // consistent with the backend's getSubscriptionStatus() shape — used by the renderer
      // to recompute subscription state from SQLite during offline init.
      if (businessId) return service.computeStatus(businessId)
      return await service.getActive()
    } catch (err) {
      console.error('subscription:getActive error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('subscription:upsert', async (_, payload) => {
    try {
      if (!payload?.id) throw new Error('Invalid payload')
      return await service.upsert(payload)
    } catch (err) {
      console.error('subscription:upsert error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('subscription:bulkUpsert', async (_, list) => {
    try {
      if (!Array.isArray(list)) {
        throw new Error('Invalid payload')
      }

      return service.bulkUpsert(list)
    } catch (err) {
      console.error('subscription:bulkUpsert error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('subscription:getUpdatedSince', async (_, since) => {
    try {
      return service.getUpdatedSince(since || '1970-01-01')
    } catch (err) {
      console.error('subscription:getUpdatedSince error', err)
      throw new Error(err.message)
    }
  })
}
