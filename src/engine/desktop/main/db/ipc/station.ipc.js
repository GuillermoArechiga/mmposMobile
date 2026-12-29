// COPY of mmPosApp/src/main/db/ipc/station.ipc.js (npm run engine). Do not edit here.
import { ipcMain } from '../../../../platform/electron.js'
import { ConfigService } from '../services/config.service.js'
import { DeviceService } from '../services/device.service.js'
import { PrintService } from '../../../../platform/print.js'
import { BusinessService } from '../services/business.service.js'

/**
 * Main-device handlers that cashier stations call over /rpc (see
 * stationChannels.js). Registered on every device; only meaningful on a main.
 */
export function registerStationIPC() {
  const deviceService = new DeviceService()
  const printService = new PrintService()
  const businessService = new BusinessService()

  // What a station needs to run the POS as this device's location. Tokens are
  // deliberately left out: cloud credentials never leave the main device.
  ipcMain.handle('station:getContext', async () => {
    const session = ConfigService.getSession()
    const user = session?.user ?? null
    // The local business row carries settings changed on this device (e.g.
    // language) that the stored session may predate.
    const businessId = user?.businessId ?? user?.business?.id ?? null
    const business = businessId ? await businessService.getById(businessId).catch(() => null) : null
    return {
      signedIn: Boolean(user),
      user,
      business: business ?? user?.business ?? null,
      subscription: session?.subscription ?? null,
      device: deviceService.getSelf() ?? null
    }
  })

  ipcMain.handle(
    'print:getCustomerTicketPayload',
    async (_, { kind, orderId, operatorUserId } = {}) => {
      if (!orderId) throw new Error('orderId required')
      return printService.getCustomerTicketPayload(kind, orderId, { operatorUserId })
    }
  )

  ipcMain.handle('print:getShiftClosePayload', async (_, shiftId) => {
    if (!shiftId) throw new Error('shiftId required')
    return printService.getShiftClosePayload(shiftId)
  })
}
