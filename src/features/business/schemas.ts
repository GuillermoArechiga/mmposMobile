import { z } from 'zod'
import { flag, optStr, str } from '../../shared/api/schema.ts'

export const businessSchema = z.object({ id: z.string(), name: str, address: optStr, language: optStr, currency: optStr, isActive: flag, createdAt: optStr, updatedAt: optStr })
export type Business = z.infer<typeof businessSchema>
export const businessResponseSchema = z.object({ business: businessSchema.nullish() })
export const updateBusinessResponseSchema = z.object({ updateBusiness: z.object({ success: z.boolean(), message: optStr, business: businessSchema.partial().nullish() }) })
