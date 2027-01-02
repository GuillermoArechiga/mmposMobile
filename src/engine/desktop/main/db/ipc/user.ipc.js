// COPY of mmPosApp/src/main/db/ipc/user.ipc.js (npm run engine). Do not edit here.
import { ipcMain } from '../../../../platform/electron.js'
import { answer } from './answer.js'
import { UserService } from '../services/user.service.js'

const service = new UserService()

export function registerUserIPC() {
  answer('user:getAll', (_, params) => service.getAll(params))

  answer('user:getById', async (_, id) => {
    if (!id) throw new Error('User ID required')
    return await service.getById(id)
  })

  answer('user:getByEmail', async (_, email) => {
    if (!email) throw new Error('Email required')
    return await service.getByEmail(email)
  })

  answer('user:getActive', () => service.getActiveUsers())

  ipcMain.handle('user:hasPins', async () => {
    try {
      return service.hasPins()
    } catch {
      return false
    }
  })

  answer('user:setPin', (_, { userId, pin }) => service.setPin({ userId, pin }))

  ipcMain.handle('user:turnOffSignIn', async (_, userId) => service.turnOffSignIn(userId))

  answer('user:clearPin', (_, userId) => service.clearPin({ userId }))

  answer('user:getByPin', async (_, pinHash) => {
    if (!pinHash) throw new Error('PIN required')
    return await service.getByPin(pinHash)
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

  answer('user:createLocal', async (_, payload) => {
    const input = payload?.input ?? payload
    if (!input?.id) throw new Error('Invalid payload')
    return await service.createLocal(input)
  })

  answer('user:updateLocal', async (_, payload) => {
    const input = payload?.input ?? payload
    if (!input?.id) throw new Error('Invalid payload')
    return await service.updateLocal(input, { actingUserId: payload?.actingUserId })
  })

  answer('user:softDelete', async (_, { id, actingUserId }) => {
    if (!id) throw new Error('User ID required')
    return await service.softDeleteLocal({ id, actingUserId })
  })

  answer('user:toggle', async (_, { id, enabled, actingUserId }) => {
    if (!id) throw new Error('User ID required')
    return await service.toggleLocal({ id, enabled, actingUserId })
  })

  answer('user:restore', async (_, { id, actingUserId }) => {
    if (!id) throw new Error('User ID required')
    return await service.restoreLocal({ id, actingUserId })
  })

  answer('user:upsert', (_, payload) => {
    if (!payload?.id) throw new Error('Invalid payload')
    return service.upsert(payload)
  })

  answer('user:bulkUpsert', (_, list) => {
    if (!Array.isArray(list)) {
      throw new Error('Invalid payload')
    }

    return service.bulkUpsert(list)
  })

  answer('user:getUpdatedSince', (_, since) => service.getUpdatedSince(since || '1970-01-01'))

  answer('user:setRfid', async (_, { userId, rfidCode }) => {
    if (!userId) throw new Error('User ID required')
    return await service.setRfid({ userId, rfidCode })
  })

  answer('user:removeRfid', async (_, userId) => {
    if (!userId) throw new Error('User ID required')
    return await service.removeRfid(userId)
  })

  answer('user:getByRfid', async (_, rfidCode) => {
    if (!rfidCode) throw new Error('RFID code required')
    return await service.getByRfid(rfidCode)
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
