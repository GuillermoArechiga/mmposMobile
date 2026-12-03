import { z } from 'zod'
import { flag, list, nullableNum, num, optStr, str } from '../../shared/api/schema.ts'

// `GET /display/customer` on the main: what the customer-facing screen shows right now, as the cashier window
// published it (mmPosApp renderer customerDisplay/customerDisplaySnapshot.js). Before the first sale of the day
// `snapshot` is null. Tolerant like every answer of the main: missing numbers become 0 / null.

export const CUSTOMER_STATES = ['idle', 'cart', 'paying', 'paid'] as const
export type CustomerState = (typeof CUSTOMER_STATES)[number]

export const customerLineSchema = z.object({
  id: z.string(),
  name: str,
  variationName: optStr,
  quantity: num,
  soldByWeight: flag,
  total: num
})

export const customerSnapshotSchema = z.object({
  state: str,
  businessName: optStr,
  currency: str,
  locale: str,
  lines: list(customerLineSchema),
  subtotal: num,
  discount: num,
  tax: num,
  total: num,
  remaining: nullableNum,
  received: nullableNum,
  change: nullableNum
})

export const customerAnswerSchema = z.object({ snapshot: customerSnapshotSchema.nullish() })

export type CustomerLine = z.infer<typeof customerLineSchema>
export type CustomerSnapshot = z.infer<typeof customerSnapshotSchema>
