// COPY of mmPosApp/src/main/db/ipc/shiftExpense.ipc.js (npm run engine). Do not edit here.
import { answer } from './answer.js'
import { assertMay } from '../services/permission.service.js'
import { ShiftExpenseService } from '../services/shiftExpense.service.js'

const service = new ShiftExpenseService()

export function registerShiftExpenseIPC() {
  answer('shiftExpense:list', (_, shiftId) => service.list(shiftId))

  answer('shiftExpense:add', (_, payload) => {
    assertMay({ userId: payload?.userId }, 'expenses')
    return service.add(payload ?? {})
  })

  answer('shiftExpense:remove', (_, payload) => {
    assertMay(payload ?? {}, 'expenses')
    return service.remove(payload ?? {})
  })
}
