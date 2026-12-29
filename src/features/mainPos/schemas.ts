import { z } from 'zod'
import { flag, list, nullableNum, num, optStr, str } from '../../shared/api/schema.ts'
import { orderSchema } from '../pos/schemas.ts'
import { auditLogSchema } from '../report/schemas.ts'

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

/** The settings only a main has (engine/admin.js ADMIN_CALLS). */
export const mainTableSchema = z.object({
  id: z.string(),
  name: str,
  seats: nullableNum,
  areaId: optStr,
  position: nullableNum,
  isActive: flag,
  deletedAt: optStr
})
export type MainTable = z.infer<typeof mainTableSchema>
export const mainAreaSchema = z.object({
  id: z.string(),
  name: str,
  position: nullableNum
})
export type MainArea = z.infer<typeof mainAreaSchema>
export const mainTablesSchema = z.object({
  tables: list(mainTableSchema),
  areas: list(mainAreaSchema)
})
export type MainTables = z.infer<typeof mainTablesSchema>

export const kitchenStationSchema = z.object({
  id: z.string(),
  name: str,
  isDefault: flag,
  categoryIds: z.array(z.string())
})
export type KitchenStation = z.infer<typeof kitchenStationSchema>
export const kitchensSchema = z.object({
  stations: list(kitchenStationSchema),
  categories: list(z.object({ id: z.string(), name: str, deletedAt: optStr }))
})
export type Kitchens = z.infer<typeof kitchensSchema>

export const mainTaxesSchema = z.object({
  rate: nullableNum,
  inclusive: z.boolean(),
  rateManaged: z.boolean(),
  modeManaged: z.boolean()
})
export type MainTaxes = z.infer<typeof mainTaxesSchema>

export const ownDeviceSchema = z.object({ name: str, deviceIdentifier: str })
export type OwnDevice = z.infer<typeof ownDeviceSchema>

const personSchema = { userName: optStr, userLastName: optStr }
export const shiftOrderSchema = z.object({
  id: z.string(),
  displayNumber: z.union([z.string(), z.number()]).nullish(),
  status: str,
  total: num,
  createdAt: optStr,
  updatedAt: optStr,
  paidAt: optStr,
  tableName: optStr,
  ...personSchema,
  paymentMethods: z.array(z.string()).nullish(),
  items: list(
    z.object({
      id: z.string(),
      itemName: optStr,
      variationName: optStr,
      quantity: num,
      total: num,
      modifiers: optStr
    })
  ),
  auditLogs: list(auditLogSchema)
})
export type ShiftOrder = z.infer<typeof shiftOrderSchema>
export const pastShiftSchema = z.object({
  id: z.string(),
  status: str,
  openedAt: optStr,
  closedAt: optStr,
  openedBy: z.object({ name: optStr, lastName: optStr }).nullish(),
  cashSession: z
    .object({
      openingCash: nullableNum,
      closingCash: nullableNum,
      expectedCash: nullableNum,
      cashSales: nullableNum,
      withdrawals: nullableNum,
      difference: nullableNum
    })
    .nullish(),
  totals: z.object({
    cash: num,
    total: num,
    orderCount: num,
    paidOrderCount: num,
    byMethod: z.record(z.string(), num)
  }),
  expenses: z.object({ total: num, items: list(shiftExpenseSchema) }),
  orders: list(shiftOrderSchema)
})
export type PastShift = z.infer<typeof pastShiftSchema>
export const shiftHistorySchema = z.object({
  items: list(pastShiftSchema),
  total: num,
  page: num,
  totalPages: num
})
export type ShiftHistory = z.infer<typeof shiftHistorySchema>
