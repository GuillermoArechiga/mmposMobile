import { z } from 'zod'
import { flag, list, nullableNum, num, optStr, str } from '../../shared/api/schema.ts'
import { orderSchema } from '../pos/schemas.ts'
import { auditLogSchema } from '../report/schemas.ts'
import { DESIGN_TOGGLES, type DesignToggle } from './domain/ticketDesign.ts'

/** What the server says about the device that is a location's main (backend publicMainInfo). */
export const mainInfoSchema = z.object({ name: str, lastSeenAt: optStr, appVersion: optStr, claimedAt: optStr })
export type MainInfo = z.infer<typeof mainInfoSchema>

export const mainStatusSchema = z.object({ isMain: z.boolean(), main: mainInfoSchema.nullish() })
export const mainClaimSchema = z.object({ isMain: z.literal(true), deviceId: z.string(), locationId: z.string() })
export const mainReleaseSchema = z.object({ released: z.boolean() })

export const shiftExpenseSchema = z.object({ id: z.string(), userId: optStr, amount: num, note: optStr, userName: optStr, userLastName: optStr, createdAt: optStr })
export type ShiftExpense = z.infer<typeof shiftExpenseSchema>

export const printerSchema = z.object({
  id: z.string(),
  name: str,
  station: optStr,
  type: z.enum(['receipt', 'kitchen', 'label']).catch('receipt'),
  connection: str,
  address: optStr,
  port: num,
  paperWidth: num,
  copies: num,
  isDefault: flag,
  isActive: flag
})
export type Printer = z.infer<typeof printerSchema>
export type PrinterType = Printer['type']

export const ticketDesignSchema = z.object({
  headerText: str,
  footerText: str,
  ...(Object.fromEntries(DESIGN_TOGGLES.map((toggle) => [toggle, z.boolean()])) as Record<DesignToggle, z.ZodBoolean>)
})
export const ticketStyleSchema = z.object({ spacing: z.enum(['normal', 'relaxed', 'loose']), size: z.enum(['normal', 'large']), font: z.enum(['mono', 'sans']) })

/** One line of a ticket as the printer would write it (engine escposPreview.js). */
export const ticketLineSchema = z.object({
  text: str,
  align: z.enum(['left', 'center', 'right']),
  bold: z.boolean(),
  tall: z.boolean(),
  wide: z.boolean(),
  /** Feed in printer dots: a normal line has 24. */
  lineDots: z.number().nullish(),
  ruleDots: z.number().nullish(),
  qr: z.boolean().nullish(),
  logo: z.object({ dataUrl: z.string(), width: z.number() }).nullish().catch(null)
})
export type TicketLine = z.infer<typeof ticketLineSchema>
const source = z.enum(['ORDER', 'CATALOG', 'SAMPLE'])
export const ticketPreviewSchema = z.union([
  z.object({ lines: z.array(ticketLineSchema), columns: z.number(), paperWidth: z.number(), style: ticketStyleSchema, source }),
  // A label has no printed form yet, on the desktop either: it is drawn with a real product.
  z.object({ business: optStr, headerText: str, item: z.object({ name: str, code: optStr, priceLabel: str }).nullable(), source })
])
export type TicketPreview = z.infer<typeof ticketPreviewSchema>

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
  categoryIds: z.array(z.string()),
  /** Single products it prepares, whatever their category says. */
  itemIds: z.array(z.string()),
  /** Where its tickets print (null: the kitchen printer). */
  printerId: optStr
})
export type KitchenStation = z.infer<typeof kitchenStationSchema>
export const kitchensSchema = z.object({
  /** Whether the tills show how far the kitchen is with each order. */
  tracking: flag,
  stations: list(kitchenStationSchema),
  categories: list(z.object({ id: z.string(), name: str, deletedAt: optStr })),
  products: list(z.object({ id: z.string(), name: str })),
  printers: list(z.object({ id: z.string(), name: str }))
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
  completedAt: optStr,
  canceledAt: optStr,
  cancelReason: optStr,
  paidAmount: num,
  tableName: optStr,
  ...personSchema,
  paymentMethods: z.array(z.string()).nullish(),
  items: list(
    z.object({
      id: z.string(),
      itemName: optStr,
      variationName: optStr,
      quantity: num,
      unitPrice: num,
      total: num,
      modifiers: optStr
    })
  ),
  auditLogs: list(auditLogSchema)
})
export type ShiftOrder = z.infer<typeof shiftOrderSchema>
export const shiftTotalsSchema = z.object({
  cash: num,
  total: num,
  orderCount: num,
  paidOrderCount: num,
  byMethod: z.record(z.string(), num)
})
export type ShiftTotals = z.infer<typeof shiftTotalsSchema>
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
  totals: shiftTotalsSchema,
  expenses: z.object({ total: num, items: list(shiftExpenseSchema) }),
  orders: list(shiftOrderSchema)
})
export type PastShift = z.infer<typeof pastShiftSchema>
const shiftStaffSchema = z.object({ id: z.string(), name: optStr, lastName: optStr, role: str })
export type ShiftStaff = z.infer<typeof shiftStaffSchema>
/** The Shift page (engine/pos.js shiftSummary). Everything is empty without an open shift. */
export const shiftSummarySchema = z.object({
  location: z.object({ name: optStr }).nullish(),
  activeShift: z.object({ id: z.string(), openedAt: optStr, cashSession: z.object({ openingCash: num }).nullish() }).nullable(),
  openedBy: z.object({ name: optStr, lastName: optStr }).nullish(),
  totals: shiftTotalsSchema,
  expenses: z.object({ total: num, items: list(shiftExpenseSchema) }),
  staff: list(shiftStaffSchema),
  orders: list(shiftOrderSchema),
  pendingOrders: num
})
export type ShiftSummary = z.infer<typeof shiftSummarySchema>
export const shiftHistorySchema = z.object({
  items: list(pastShiftSchema),
  total: num,
  page: num,
  totalPages: num
})
export type ShiftHistory = z.infer<typeof shiftHistorySchema>
