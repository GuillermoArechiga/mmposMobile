// COPY of mmPosApp/src/main/db/ipc/shiftExpense.ipc.js (npm run engine). Do not edit here.
import { ipcMain } from '../../../../platform/electron.js'
import { assertMay } from '../services/permission.service.js'
import { ShiftExpenseService } from '../services/shiftExpense.service.js'

const service = new ShiftExpenseService()

export function registerShiftExpenseIPC() {
  ipcMain.handle('shiftExpense:list', async (_, shiftId) => {
    try {
      return service.list(shiftId)
    } catch (err) {
      console.error('shiftExpense:list error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('shiftExpense:add', async (_, payload) => {
    try {
      assertMay({ userId: payload?.userId }, 'expenses')
      return service.add(payload ?? {})
    } catch (err) {
      console.error('shiftExpense:add error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('shiftExpense:remove', async (_, payload) => {
    try {
      assertMay(payload ?? {}, 'expenses')
      return service.remove(payload ?? {})
    } catch (err) {
      console.error('shiftExpense:remove error', err)
      throw new Error(err.message)
    }
  })
}
