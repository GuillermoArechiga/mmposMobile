// COPY of mmPosApp/src/main/db/ipc/shift.ipc.js (npm run engine). Do not edit here.
import { ipcMain } from '../../../../platform/electron.js'
import { assertMay } from '../services/permission.service.js'
import { ShiftService } from '../services/shift.service.js'
import { LocationService } from '../services/location.service.js'
import { UserService } from '../services/user.service.js'
import { PrintService } from '../../../../platform/print.js'

const service = new ShiftService()
const locationService = new LocationService()
const userService = new UserService()
const printService = new PrintService()

export function registerShiftIPC() {
  ipcMain.handle('shift:getById', async (_, id) => {
    try {
      if (!id) throw new Error('Shift ID required')
      return await service.getById(id)
    } catch (err) {
      console.error('shift:getById error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('shift:getActive', async (_, params) => {
    try {
      if (!params?.locationId) {
        throw new Error('locationId required')
      }

      return await service.getActive(params)
    } catch (err) {
      console.error('shift:getActive error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('shift:getAll', async () => {
    try {
      return await service.getAll()
    } catch (err) {
      console.error('shift:getAll error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('shift:getHistory', async (_, { locationId, page, pageSize, from, to } = {}) => {
    try {
      return await service.getHistory(locationId, page, pageSize, { from, to })
    } catch (err) {
      console.error('shift:getHistory error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('shift:printClose', async (_, shiftId) => {
    try {
      if (!shiftId) throw new Error('shiftId required')
      await printService.printShiftClose(shiftId)
    } catch (err) {
      console.error('shift:printClose error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('shift:getSummary', async (_, params) => {
    try {
      if (!params?.locationId) {
        throw new Error('locationId required')
      }

      return await service.getSummary(params)
    } catch (err) {
      console.error('shift:getSummary error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('shift:upsertFull', async (_, payload) => {
    try {
      if (!payload?.id) throw new Error('Invalid payload')
      return await service.upsertFull(payload)
    } catch (err) {
      console.error('shift:upsertFull error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('shift:open', async (_, payload) => {
    try {
      let { locationId, userId } = payload || {}

      if (!userId) throw new Error('userId is required')
      assertMay({ userId }, 'shift')

      // Verify user exists in local SQLite (prevents FK failure)
      const userExists = await userService.exists(userId)
      if (!userExists) throw new Error('User not found in local database. Please re-authenticate.')

      // Verify the location exists locally — resolveRequiredId now throws
      // rather than silently substituting a different location when the
      // requested one isn't found (e.g. stale/still-syncing local cache).
      locationId = locationService.resolveRequiredId(locationId, {
        missingMessage: 'No location assigned. Please set a location first.'
      })

      return await service.openShift({ ...payload, locationId, userId })
    } catch (err) {
      console.error('shift:open error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('shift:close', async (_, payload) => {
    try {
      if (!payload?.shiftId) {
        throw new Error('shiftId required')
      }

      assertMay({ userId: payload.userId }, 'shift')
      return await service.closeShift(payload)
    } catch (err) {
      console.error('shift:close error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('shift:getUpdatedSince', async (_, since) => {
    try {
      return await service.getUpdatedSince(since || '1970-01-01')
    } catch (err) {
      console.error('shift:getUpdatedSince error', err)
      throw new Error(err.message)
    }
  })
}
