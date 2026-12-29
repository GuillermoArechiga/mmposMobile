import { z } from 'zod'
import { list, nullableNum, num, optStr, str } from '../../shared/api/schema.ts'
import { orderSchema } from '../pos/schemas.ts'

/** What the server says about the device that is a location's main (backend publicMainInfo). */
export const mainInfoSchema = z.object({ name: str, lastSeenAt: optStr, appVersion: optStr, claimedAt: optStr })
export type MainInfo = z.infer<typeof mainInfoSchema>

export const mainStatusSchema = z.object({ isMain: z.boolean(), main: mainInfoSchema.nullish() })
export const mainClaimSchema = z.object({ isMain: z.literal(true), deviceId: z.string(), locationId: z.string() })
export const mainReleaseSchema = z.object({ released: z.boolean() })

export const shiftExpenseSchema = z.object({ id: z.string(), userId: optStr, amount: num, note: optStr, userName: optStr, createdAt: optStr })
export type ShiftExpense = z.infer<typeof shiftExpenseSchema>

/** The open shift, ready to close (engine/pos.js shiftSummary). */
export const shiftSummarySchema = z.object({
  shift: z.object({ id: z.string(), openedAt: optStr, cashSession: z.object({ openingCash: num }).nullish() }),
  openedBy: optStr,
  totals: z.object({ cash: num, total: num, paidOrderCount: num, byMethod: z.record(z.string(), num) }),
  expenses: z.object({ total: num, items: list(shiftExpenseSchema) }),
  pendingOrders: num
})
export type ShiftSummary = z.infer<typeof shiftSummarySchema>

export const printerSchema = z.object({ type: z.enum(['receipt', 'kitchen']), address: str, port: num, paperWidth: num })
export type Printer = z.infer<typeof printerSchema>
export type PrinterType = Printer['type']

export const closedShiftSchema = z.object({ id: z.string(), cashSession: z.object({ closingCash: nullableNum, expectedCash: nullableNum }) })
export type ClosedShift = z.infer<typeof closedShiftSchema>

/** A Rappi (or other platform) order still open on this main. */
export const deliveryOrderSchema = orderSchema.extend({ deliveryPlatform: str, deliveryStatus: optStr, externalOrderId: str })
export type DeliveryOrder = z.infer<typeof deliveryOrderSchema>
export const unlinkedItemSchema = z.object({ id: z.string(), itemId: optStr, externalName: optStr })
export type UnlinkedItem = z.infer<typeof unlinkedItemSchema>
