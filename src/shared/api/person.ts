import { z } from 'zod'
import { flag, optStr, str } from './schema.ts'

/** What every answer about a person brings: whoever signed in and everyone in the staff list. */
export const personFields = {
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
  createdAt: optStr
}
