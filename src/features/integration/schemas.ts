import { z } from 'zod'
import { flag, list, optStr, str } from '../../shared/api/schema.ts'

export const facturamaConnectionSchema = z.object({
  id: z.string(),
  businessId: optStr,
  locationId: optStr,
  environment: str,
  expeditionPlace: str,
  isActive: flag,
  createdAt: optStr,
  updatedAt: optStr
})
export type FacturamaConnection = z.infer<typeof facturamaConnectionSchema>
export const facturamaConnectionsResponseSchema = z.object({ facturamaConnections: list(facturamaConnectionSchema) })

const base = { success: z.boolean(), message: optStr }
export const facturamaMutationSchema = (key: string) => z.object({ [key]: z.object({ ...base, connection: facturamaConnectionSchema.partial().nullish() }) })

export const integrationDevicesSchema = z.object({ integrationDevices: list(z.object({ id: z.string(), name: optStr })) })
export const deviceAssignmentSchema = (key: string) => z.object({ [key]: z.object(base) })

export const deliveryConnectionsSchema = z.object({ deliveryPlatformConnections: list(z.object({ id: z.string(), platform: str, locationId: optStr, isActive: flag })) })
