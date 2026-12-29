// COPY of mmPosApp/src/main/db/ipc/paymentMethod.ipc.js (npm run engine). Do not edit here.
import { ipcMain } from '../../../../platform/electron.js'
import { PaymentMethodService } from '../services/paymentMethod.service.js'

const service = new PaymentMethodService()

export function registerPaymentMethodIPC() {
  ipcMain.handle('paymentMethod:getAll', async () => {
    try {
      return service.getAll()
    } catch (err) {
      console.error('paymentMethod:getAll error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('paymentMethod:update', async (_, methods) => {
    try {
      return service.update(methods)
    } catch (err) {
      console.error('paymentMethod:update error', err)
      throw new Error(err.message)
    }
  })
}
