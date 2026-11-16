import { z } from 'zod'
import { flag, list, str } from '../../shared/api/schema.ts'

export const categorySchema = z.object({ id: z.string(), name: str, isActive: flag })
export type Category = z.infer<typeof categorySchema>
export const categoriesSchema = list(categorySchema)
