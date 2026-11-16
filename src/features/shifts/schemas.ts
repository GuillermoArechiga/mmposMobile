import { z } from 'zod'
import { list, nullableNum, num, optStr, page, str } from '../../shared/api/schema.ts'

const cashSession = z
  .object({
    openingCash: num,
    closingCash: nullableNum,
    expectedCash: nullableNum,
    difference: nullableNum
  })
  .nullish()
  .transform((c) => c ?? null)

const totals = z
  .object({
    cash: num,
    card: num,
    wallet: num,
    other: num,
    total: num,
    orderCount: num,
    paidOrderCount: num
  })
  .nullish()
  .transform((t) => t ?? { cash: 0, card: 0, wallet: 0, other: 0, total: 0, orderCount: 0, paidOrderCount: 0 })

const expense = z.object({ id: str, amount: num, note: str, createdAt: optStr })

/** One row of shift:getHistory (also the shape shift:getActive returns, minus totals). */
export const shiftSchema = z.object({
  id: z.string(),
  locationId: str,
  status: str,
  openedAt: optStr,
  closedAt: optStr,
  cashSession,
  totals,
  openedBy: z
    .object({ name: str, lastName: str })
    .nullish()
    .transform((o) => o ?? { name: '', lastName: '' }),
  expenses: z
    .object({ total: num, items: list(expense) })
    .nullish()
    .transform((e) => e ?? { total: 0, items: [] })
})
export type Shift = z.infer<typeof shiftSchema>

export const shiftsPageSchema = page(shiftSchema)
export type ShiftsPage = z.infer<typeof shiftsPageSchema>

/** print:getShiftClosePayload — the same close-out the printed ticket shows. */
export const shiftCloseSchema = z.object({
  data: z.object({
    expensesTotal: num,
    expenses: list(expense),
    totals: z.object({ cash: num, card: num, wallet: num, other: num, total: num }),
    cashSession,
    extras: z
      .object({
        sales: z
          .object({ gross: num, discount: num, net: num, tax: num, paidCount: num, averageTicket: num })
          .nullish()
          .transform((s) => s ?? { gross: 0, discount: 0, net: 0, tax: 0, paidCount: 0, averageTicket: 0 }),
        topProducts: list(z.object({ name: str, quantity: num, total: num })),
        canceled: z
          .object({ count: num, total: num })
          .nullish()
          .transform((c) => c ?? { count: 0, total: 0 }),
        removed: z
          .object({ count: num, total: num })
          .nullish()
          .transform((r) => r ?? { count: 0, total: 0 })
      })
      .nullish()
      .transform(
        (e) =>
          e ?? {
            sales: { gross: 0, discount: 0, net: 0, tax: 0, paidCount: 0, averageTicket: 0 },
            topProducts: [],
            canceled: { count: 0, total: 0 },
            removed: { count: 0, total: 0 }
          }
      ),
    orderCount: num,
    paidOrderCount: num
  })
})
export type ShiftClose = z.infer<typeof shiftCloseSchema>['data']
