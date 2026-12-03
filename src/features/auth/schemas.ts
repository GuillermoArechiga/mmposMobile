import { z } from 'zod'
import { flag, optStr, str } from '../../shared/api/schema.ts'

export const authUserSchema = z.object({
  id: z.string(),
  name: str,
  lastName: str,
  email: optStr,
  phone: optStr,
  phonePrefix: optStr,
  role: str,
  businessId: optStr,
  locationId: optStr,
  isActive: flag,
  createdAt: optStr,
  business: z
    .object({ id: z.string(), name: str, address: optStr, language: optStr, currency: optStr, isActive: flag })
    .nullish()
    .transform((b) => b ?? null)
})
export type AuthUser = z.infer<typeof authUserSchema>

const result = <T extends z.ZodTypeAny>(data: T) =>
  z.object({ success: z.boolean(), message: optStr, data: data.nullish() })

export const loginSchema = z.object({
  login: result(z.object({ accessToken: z.string(), refreshToken: z.string().nullish(), user: authUserSchema.nullish() }))
})
export const meSchema = z.object({ me: result(authUserSchema) })
export const plainResultSchema = (key: string) => z.object({ [key]: z.object({ success: z.boolean(), message: optStr }) })
