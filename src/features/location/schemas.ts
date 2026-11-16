import { z } from 'zod'
import { flag, list, optStr, str } from '../../shared/api/schema.ts'

export const locationDetailSchema = z.object({
  id: z.string(),
  name: str,
  code: optStr,
  isActive: flag,
  address: optStr,
  city: optStr,
  state: optStr,
  zipCode: optStr,
  country: optStr,
  phone: optStr,
  timezone: optStr
})
export type LocationDetail = z.infer<typeof locationDetailSchema>
export const locationDetailsSchema = list(locationDetailSchema)
