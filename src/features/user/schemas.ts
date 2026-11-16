import { z } from 'zod'
import { flag, list, optStr, str } from '../../shared/api/schema.ts'

export const teamMemberSchema = z.object({
  id: z.string(),
  name: str,
  lastName: str,
  email: optStr,
  phone: optStr,
  role: str,
  isActive: flag,
  locationId: optStr,
  locationName: optStr
})
export type TeamMember = z.infer<typeof teamMemberSchema>
export const teamSchema = list(teamMemberSchema)
