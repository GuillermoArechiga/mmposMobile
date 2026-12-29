import { z } from 'zod'
import { flag, list, nullableNum, optStr, str } from '../../shared/api/schema.ts'

/** One row of the `locations` query (mmPosWeb api/location.gql.js). */
export const locationSchema = z.object({
  id: z.string(),
  businessId: optStr,
  name: str,
  code: optStr,
  isActive: flag,
  address: optStr,
  city: optStr,
  state: optStr,
  country: optStr,
  phone: optStr,
  // Only a main POS answers these.
  zipCode: optStr,
  latitude: nullableNum,
  longitude: nullableNum,
  timezone: optStr,
  taxRate: z.number().nullish(),
  pricesIncludeTax: z.boolean().nullish(),
  createdAt: optStr,
  updatedAt: optStr
})
export type Location = z.infer<typeof locationSchema>

export const locationsResponseSchema = z.object({ locations: list(locationSchema) })

const mutationResult = (key: string) =>
  z.object({ [key]: z.object({ success: z.boolean(), message: optStr, location: locationSchema.partial().nullish() }) })
export const createLocationResponseSchema = mutationResult('createLocation')
export const updateLocationResponseSchema = mutationResult('updateLocation')
export const enableLocationResponseSchema = mutationResult('enableLocation')
export const disableLocationResponseSchema = mutationResult('disableLocation')
