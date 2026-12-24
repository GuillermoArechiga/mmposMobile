// COPY of mmPosApp/src/main/db/ipc/business.ipc.js (npm run engine). Do not edit here.
import { Buffer } from '../../../../platform/buffer.js'
import { ipcMain } from '../../../../platform/electron.js'
import { BusinessService } from '../services/business.service.js'
import { ConfigService } from '../services/config.service.js'

const service = new BusinessService()
const BUSINESS_EDIT_ROLES = new Set(['ADMIN', 'SUPER_ADMIN'])

function assertCanEditBusiness() {
  const token = ConfigService.getAccessToken()
  if (!token) throw new Error('Unauthorized')
  try {
    const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64').toString())
    if (!BUSINESS_EDIT_ROLES.has(payload.role)) throw new Error('Unauthorized')
  } catch (err) {
    if (err.message === 'Unauthorized') throw err
    throw new Error('Unauthorized')
  }
}

export function registerBusinessIPC() {
  ipcMain.handle('business:getById', async (_, id) => {
    try {
      return await service.getById(id)
    } catch (err) {
      console.error('business:getById error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('business:upsert', async (_, input) => {
    try {
      if (!input?.id) throw new Error('Business ID is required')
      return await service.upsert(input)
    } catch (err) {
      console.error('business:upsert error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('business:update', async (_, input) => {
    try {
      if (!input?.id) throw new Error('Business ID is required')
      assertCanEditBusiness()
      return await service.update(input)
    } catch (err) {
      console.error('business:update error', err)
      throw new Error(err.message)
    }
  })
}
