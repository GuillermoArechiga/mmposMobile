import { z } from 'zod'
import { flag, list, optStr, str } from '../../shared/api/schema.ts'

/** station:getContext — who the main device is signed in as and the business it serves. */
export const stationContextSchema = z.object({
  signedIn: flag,
  user: z
    .object({ id: optStr, name: str, lastName: str, role: str })
    .nullish()
    .transform((u) => u ?? null),
  business: z
    .object({ id: optStr, name: str, address: optStr, language: optStr, currency: optStr })
    .nullish()
    .transform((b) => b ?? null),
  device: z
    .object({ id: optStr, name: str, locationId: optStr })
    .nullish()
    .transform((d) => d ?? null)
})
export type StationContext = z.infer<typeof stationContextSchema>

/** location:getAll */
export const locationSchema = z.object({ id: z.string(), name: str, isActive: flag })
export const locationsSchema = list(locationSchema)
export type Location = z.infer<typeof locationSchema>
