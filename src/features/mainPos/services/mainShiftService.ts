import { z } from 'zod'
import { rpc } from '../../../shared/lan/rpc.ts'
import { closedShiftSchema, shiftSummarySchema } from '../schemas.ts'

/** The drawer of the open shift: only the main itself may do these (engine/pos.js MAIN_CALLS). */
export const mainShiftService = {
  summary: () => rpc.call('shift:summary', [], { schema: shiftSummarySchema.nullish() }),
  close: (shiftId: string, closingCash: number) => rpc.call('shift:close', [{ shiftId, closingCash }], { schema: closedShiftSchema }),
  /** The printed closing report; fails when it did not reach the printer. */
  print: (shiftId: string) => rpc.call('shift:printClose', [{ shiftId }], { schema: z.unknown() }),
  addExpense: (shiftId: string, amount: number, note: string) => rpc.call('shiftExpense:add', [{ shiftId, amount, note }], { schema: z.unknown() }),
  removeExpense: (id: string) => rpc.call('shiftExpense:remove', [{ id }], { schema: z.unknown() })
}
