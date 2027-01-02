// COPY of mmPosApp/src/main/db/ipc/business.ipc.js (npm run engine). Do not edit here.
import { Buffer } from '../../../../platform/buffer.js'
import { answer } from './answer.js'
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
  answer('business:getById', (_, id) => service.getById(id))

  answer('business:upsert', async (_, input) => {
    if (!input?.id) throw new Error('Business ID is required')
    return await service.upsert(input)
  })

  answer('business:update', async (_, input) => {
    if (!input?.id) throw new Error('Business ID is required')
    assertCanEditBusiness()
    return await service.update(input)
  })
}
