import { z } from 'zod'

export const accountDeletionSchema = z.object({ deleteMyAccount: z.object({ success: z.boolean(), message: z.string().nullish() }) })
