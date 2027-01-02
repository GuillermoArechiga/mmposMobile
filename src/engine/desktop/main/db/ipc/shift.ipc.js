// COPY of mmPosApp/src/main/db/ipc/shift.ipc.js (npm run engine). Do not edit here.
import { answer } from './answer.js'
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
  answer('shift:getById', async (_, id) => {
    if (!id) throw new Error('Shift ID required')
    return await service.getById(id)
  })

  answer('shift:getActive', async (_, params) => {
    if (!params?.locationId) {
      throw new Error('locationId required')
    }

    return await service.getActive(params)
  })

  answer('shift:getAll', () => service.getAll())

  answer('shift:getHistory', (_, { locationId, page, pageSize, from, to } = {}) =>
    service.getHistory(locationId, page, pageSize, { from, to })
  )

  answer('shift:printClose', async (_, shiftId) => {
    if (!shiftId) throw new Error('shiftId required')
    await printService.printShiftClose(shiftId)
  })

  answer('shift:getSummary', async (_, params) => {
    if (!params?.locationId) {
      throw new Error('locationId required')
    }

    return await service.getSummary(params)
  })

  answer('shift:upsertFull', async (_, payload) => {
    if (!payload?.id) throw new Error('Invalid payload')
    return await service.upsertFull(payload)
  })

  answer('shift:open', async (_, payload) => {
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
  })

  answer('shift:close', async (_, payload) => {
    if (!payload?.shiftId) {
      throw new Error('shiftId required')
    }

    assertMay({ userId: payload.userId }, 'shift')
    return await service.closeShift(payload)
  })

  answer('shift:getUpdatedSince', (_, since) => service.getUpdatedSince(since || '1970-01-01'))
}
