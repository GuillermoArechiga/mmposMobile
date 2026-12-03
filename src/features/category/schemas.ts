import { z } from 'zod'
import { flag, list, optStr, str } from '../../shared/api/schema.ts'

export const categorySchema = z.object({ id: z.string(), name: str, isActive: flag })
export type Category = z.infer<typeof categorySchema>
export const categoriesSchema = list(categorySchema)

// ── GraphQL (web) shape ─────────────────────────────────────────────────────
export const categoryRowSchema = z.object({ id: z.string(), name: str, isActive: flag, createdAt: optStr, updatedAt: optStr })
export type CategoryRow = z.infer<typeof categoryRowSchema>
export const categoriesResponseSchema = z.object({ categories: list(categoryRowSchema) })
export const categoryMutationSchema = (key: string) =>
  z.object({ [key]: z.object({ success: z.boolean(), message: optStr, category: categoryRowSchema.partial().nullish() }) })
