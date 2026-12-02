import { z } from 'zod'
import { list, num, optStr, str } from '../../shared/api/schema.ts'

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

export const kitchenOrderSchema = z.object({
  id: z.string(),
  status: str,
  tableName: optStr,
  notes: optStr,
  createdAt: optStr,
  items: list(kitchenItemSchema)
})

export const kitchenBoardSchema = z.object({ orders: list(kitchenOrderSchema) })

export type KitchenModifier = z.infer<typeof kitchenModifierSchema>
export type KitchenItem = z.infer<typeof kitchenItemSchema>
export type KitchenOrder = z.infer<typeof kitchenOrderSchema>
