// COPY of mmPosApp/src/main/db/ipc/user.ipc.js (npm run engine). Do not edit here.
import { ipcMain } from '../../../../platform/electron.js'
import { UserService } from '../services/user.service.js'

const service = new UserService()

export function registerUserIPC() {
  ipcMain.handle('user:getAll', async (_, params) => {
    try {
      return await service.getAll(params)
    } catch (err) {
      console.error('user:getAll error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('user:getById', async (_, id) => {
    try {
      if (!id) throw new Error('User ID required')
      return await service.getById(id)
    } catch (err) {
      console.error('user:getById error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('user:getByEmail', async (_, email) => {
    try {
      if (!email) throw new Error('Email required')
      return await service.getByEmail(email)
    } catch (err) {
      console.error('user:getByEmail error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('user:getActive', async () => {
    try {
      return await service.getActiveUsers()
    } catch (err) {
      console.error('user:getActive error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('user:hasPins', async () => {
    try {
      return service.hasPins()
    } catch {
      return false
    }
  })

  ipcMain.handle('user:setPin', async (_, { userId, pin }) => {
    try {
      return await service.setPin({ userId, pin })
    } catch (err) {
      console.error('user:setPin error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('user:turnOffSignIn', async (_, userId) => service.turnOffSignIn(userId))

  ipcMain.handle('user:clearPin', async (_, userId) => {
    try {
      return await service.clearPin({ userId })
    } catch (err) {
      console.error('user:clearPin error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('user:getByPin', async (_, pinHash) => {
    try {
      if (!pinHash) throw new Error('PIN required')
      return await service.getByPin(pinHash)
    } catch (err) {
      console.error('user:getByPin error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('user:validatePin', async (_, payload) => {
    try {
      const { pinHash } = payload || {}
      if (!pinHash) return null
      return await service.validatePin(pinHash)
    } catch (err) {
      // Wrong PIN is normal — no stack trace needed
      if (err.message === 'INVALID_PIN' || err.message === 'PIN_REQUIRED') return null
      // The lock screen has them choose their own.
      if (err.message === 'PIN_IS_DEFAULT') throw err
      console.warn('user:validatePin unexpected error:', err.message)
      return null
    }
  })

  ipcMain.handle('user:defaultPinPeople', () => service.peopleWithDefaultPin())

  ipcMain.handle('user:replaceDefaultPin', (_, payload) => service.replaceDefaultPin(payload ?? {}))

  ipcMain.handle('user:createLocal', async (_, payload) => {
    try {
      const input = payload?.input ?? payload
      if (!input?.id) throw new Error('Invalid payload')
      return await service.createLocal(input)
    } catch (err) {
      console.error('user:createLocal error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('user:updateLocal', async (_, payload) => {
    try {
      const input = payload?.input ?? payload
      if (!input?.id) throw new Error('Invalid payload')
      return await service.updateLocal(input, { actingUserId: payload?.actingUserId })
    } catch (err) {
      console.error('user:updateLocal error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('user:softDelete', async (_, { id, actingUserId }) => {
    try {
      if (!id) throw new Error('User ID required')
      return await service.softDeleteLocal({ id, actingUserId })
    } catch (err) {
      console.error('user:softDelete error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('user:toggle', async (_, { id, enabled, actingUserId }) => {
    try {
      if (!id) throw new Error('User ID required')
      return await service.toggleLocal({ id, enabled, actingUserId })
    } catch (err) {
      console.error('user:toggle error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('user:restore', async (_, { id, actingUserId }) => {
    try {
      if (!id) throw new Error('User ID required')
      return await service.restoreLocal({ id, actingUserId })
    } catch (err) {
      console.error('user:restore error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('user:upsert', async (_, payload) => {
    try {
      if (!payload?.id) throw new Error('Invalid payload')
      return service.upsert(payload)
    } catch (err) {
      console.error('user:upsert error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('user:bulkUpsert', async (_, list) => {
    try {
      if (!Array.isArray(list)) {
        throw new Error('Invalid payload')
      }

      return service.bulkUpsert(list)
    } catch (err) {
      console.error('user:bulkUpsert error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('user:getUpdatedSince', async (_, since) => {
    try {
      return service.getUpdatedSince(since || '1970-01-01')
    } catch (err) {
      console.error('user:getUpdatedSince error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('user:setRfid', async (_, { userId, rfidCode }) => {
    try {
      if (!userId) throw new Error('User ID required')
      return await service.setRfid({ userId, rfidCode })
    } catch (err) {
      console.error('user:setRfid error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('user:removeRfid', async (_, userId) => {
    try {
      if (!userId) throw new Error('User ID required')
      return await service.removeRfid(userId)
    } catch (err) {
      console.error('user:removeRfid error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('user:getByRfid', async (_, rfidCode) => {
    try {
      if (!rfidCode) throw new Error('RFID code required')
      return await service.getByRfid(rfidCode)
    } catch (err) {
      console.error('user:getByRfid error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('user:validateRfid', async (_, rfidCode) => {
    try {
      if (!rfidCode) return null
      return await service.validateRfid(rfidCode)
    } catch (err) {
      if (err.message === 'INVALID_RFID' || err.message === 'RFID_REQUIRED') return null
      console.warn('user:validateRfid unexpected error:', err.message)
      return null
    }
  })

  ipcMain.handle('user:hasRfids', async () => {
    try {
      return service.hasRfids()
    } catch {
      return false
    }
  })
}
