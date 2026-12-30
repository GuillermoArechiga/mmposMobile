import { z } from 'zod'
import { flag, list, optStr, str } from '../../shared/api/schema.ts'

/** `users` / `user` (mmPosWeb api/user.gql.js). */
export const userSchema = z.object({
  id: z.string(),
  name: str,
  lastName: str,
  email: optStr,
  phone: optStr,
  phonePrefix: optStr,
  role: str,
  businessId: optStr,
  locationId: optStr,
  business: z.object({ id: str, name: str, language: optStr }).nullish().transform((b) => b ?? null),
  location: z.object({ id: str, name: str }).nullish().transform((l) => l ?? null),
  /** Only the server says it: whether they have a PIN to unlock a till with. */
  hasPin: z.boolean().optional(),
  /** Only a main says it: whether they have a card to unlock the till with. */
  hasRfid: z.boolean().optional(),
  isActive: flag,
  deletedAt: optStr,
  createdAt: optStr,
  updatedAt: optStr
})
export type User = z.infer<typeof userSchema>
export const usersResponseSchema = z.object({ users: list(userSchema) })
export const userResponseSchema = z.object({ user: userSchema.nullish() })

const base = { success: z.boolean(), message: optStr }
export const userMutationSchema = (key: string) => z.object({ [key]: z.object({ ...base, user: userSchema.partial().nullish() }) })
