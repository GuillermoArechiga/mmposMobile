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
  modifiers: list(kitchenModifierSchema)
})

/** Who is preparing an order at the station this display shows (taken with their own PIN). */
export const assigneeSchema = z.object({ id: z.string(), name: str, role: optStr, assignedAt: optStr })

export const kitchenOrderSchema = z.object({
  id: z.string(),
  status: str,
  tableName: optStr,
  notes: optStr,
  createdAt: optStr,
  items: list(kitchenItemSchema),
  assignedTo: assigneeSchema.nullish().transform((v) => v ?? null)
})

export const kitchenBoardSchema = z.object({ orders: list(kitchenOrderSchema) })

/** `GET /kitchen/stations`: the stations a kitchen display can choose from (none: one kitchen). */
export const stationSchema = z.object({ id: z.string(), name: str, isDefault: flag })
export const stationsAnswerSchema = z.object({ stations: list(stationSchema) })

/** `POST /kitchen/assign|release`: the main answers 200 with `ok:false` and a code when it refuses. */
export const assignAnswerSchema = z.object({ ok: flag, error: optStr, assignedTo: assigneeSchema.nullish().transform((v) => v ?? null) })

export type KitchenStation = z.infer<typeof stationSchema>
export type Assignee = z.infer<typeof assigneeSchema>
export type AssignAnswer = z.infer<typeof assignAnswerSchema>
export type KitchenModifier = z.infer<typeof kitchenModifierSchema>
export type KitchenItem = z.infer<typeof kitchenItemSchema>
export type KitchenOrder = z.infer<typeof kitchenOrderSchema>
