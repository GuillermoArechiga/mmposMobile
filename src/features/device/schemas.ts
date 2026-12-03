import { z } from 'zod'
import { flag, list, optStr, str } from '../../shared/api/schema.ts'

export const devicesResponseSchema = z.object({
  devices: list(z.object({ id: str, name: optStr, type: optStr, locationId: optStr, posType: optStr, isActive: flag }))
})
export type Device = z.infer<typeof devicesResponseSchema>['devices'][number]

/**
 * Is there at least one active RESTAURANT device paired to this location? Only then do orders have tables;
 * "all locations" and retail-only locations get the plain, table-less list (same rule as the web).
 */
export const locationHasRestaurantDevice = (devices: readonly Device[], locationId: string | null): boolean =>
  Boolean(locationId) && devices.some((d) => d.locationId === locationId && d.posType === 'RESTAURANT' && d.isActive)
