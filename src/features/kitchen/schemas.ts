import { z } from 'zod'
import { flag, list, num, optStr, str } from '../../shared/api/schema.ts'

// `GET /display/kitchen` on the main (mmPosApp main/lib/localNetworkServer.js queryKitchenOrders): the location's
// orders still being prepared, oldest first, each with its lines and their modifiers. Tolerant like every answer of
// the main (docs/lan-api.md): missing fields get safe defaults.

export const kitchenModifierSchema = z.object({ action: str, name: str })

export const kitchenItemSchema = z.object({
  id: z.string(),
  quantity: num,
  name: str,
  variationName: optStr,
  notes: optStr,
  soldByWeight: flag,
  /** Where this line is: PENDING, IN_PROGRESS or READY. */
  stage: str,
  modifiers: list(kitchenModifierSchema)
})

/** Who is preparing an order, when they said so with their PIN (a screen with an older app). */
export const assigneeSchema = z.object({ id: z.string(), name: str, role: optStr, assignedAt: optStr })

export const kitchenOrderSchema = z.object({
  id: z.string(),
  status: str,
  tableName: optStr,
  notes: optStr,
  createdAt: optStr,
  /** Since when it waits to be taken to the customer. */
  readyAt: optStr,
  items: list(kitchenItemSchema),
  assignedTo: assigneeSchema.nullish().transform((v) => v ?? null)
})

export const kitchenBoardSchema = z.object({ orders: list(kitchenOrderSchema) })

/** `GET /kitchen/stations`: the stations a kitchen display can choose from (none: one kitchen). */
export const stationSchema = z.object({ id: z.string(), name: str, isDefault: flag })
export const stationsAnswerSchema = z.object({ stations: list(stationSchema) })

/** `POST /kitchen/progress`: where the order is now at this screen (null: delivered), or `ok:false` and a code. */
export const moveAnswerSchema = z.object({ ok: flag, error: optStr, status: optStr })

export type KitchenStation = z.infer<typeof stationSchema>
export type Assignee = z.infer<typeof assigneeSchema>
export type MoveAnswer = z.infer<typeof moveAnswerSchema>
export type KitchenModifier = z.infer<typeof kitchenModifierSchema>
export type KitchenItem = z.infer<typeof kitchenItemSchema>
export type KitchenOrder = z.infer<typeof kitchenOrderSchema>
