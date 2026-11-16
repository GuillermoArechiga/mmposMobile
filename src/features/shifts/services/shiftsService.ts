import { z } from 'zod'
import { rpc } from '../../../shared/lan/rpc.ts'
import { shiftCloseSchema, shiftsPageSchema, type ShiftClose, type ShiftsPage } from '../schemas.ts'

export const SHIFTS_PAGE_SIZE = 20

export const shiftsService = {
  getHistory: (locationId: string | null, page = 1): Promise<ShiftsPage> =>
    rpc.call('shift:getHistory', [{ locationId: locationId ?? undefined, page, pageSize: SHIFTS_PAGE_SIZE }], {
      schema: shiftsPageSchema
    }),
  addExpense: (input: { shiftId: string; amount: number; note: string }) =>
    rpc.call('shiftExpense:add', [input], { schema: z.unknown() }),
  removeExpense: (id: string) => rpc.call('shiftExpense:remove', [{ id }], { schema: z.unknown() }),
  getClose: async (shiftId: string): Promise<ShiftClose> =>
    (await rpc.call('print:getShiftClosePayload', [shiftId], { schema: shiftCloseSchema })).data
}
