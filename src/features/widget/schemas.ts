import { z } from 'zod'

export const widgetTokenSchema = z.object({
  createWidgetToken: z.object({ success: z.boolean(), message: z.string().nullish(), token: z.string().nullish() })
})
