import { z } from 'zod'
import { flag, list, nullableNum, optStr, str } from '../../shared/api/schema.ts'

export const facturamaConnectionSchema = z.object({
  id: z.string(),
  businessId: optStr,
  locationId: optStr,
  environment: str,
  expeditionPlace: str,
  isActive: flag,
  /** Facturama's site, where the owner signs in to buy folios. */
  storeUrl: optStr,
  createdAt: optStr,
  updatedAt: optStr
})
export type FacturamaConnection = z.infer<typeof facturamaConnectionSchema>
export const facturamaConnectionsResponseSchema = z.object({ facturamaConnections: list(facturamaConnectionSchema) })

export const integrationCountriesSchema = z.object({ integrationCountries: list(z.string()) })

export const facturamaLinksSchema = z.object({ facturamaLinks: z.object({ registerUrl: z.string(), pricesUrl: z.string() }) })
export type FacturamaLinks = z.infer<typeof facturamaLinksSchema>['facturamaLinks']

const base = { success: z.boolean(), message: optStr }
const facturamaAccountSchema = z.object({ rfc: optStr, taxName: optStr, plan: optStr, remainingFolios: nullableNum, expiresAt: optStr })
export type FacturamaAccount = z.infer<typeof facturamaAccountSchema>
export const facturamaAccountResponseSchema = z.object({ facturamaAccount: z.object({ ...base, account: facturamaAccountSchema.nullish().transform((a) => a ?? null) }) })
export const facturamaMutationSchema = (key: string) => z.object({ [key]: z.object({ ...base, connection: facturamaConnectionSchema.partial().nullish() }) })

export const integrationDevicesSchema = z.object({ integrationDevices: list(z.object({ id: z.string(), name: optStr })) })
export const deviceAssignmentSchema = (key: string) => z.object({ [key]: z.object(base) })

export const deliveryConnectionSchema = z.object({ id: z.string(), businessId: optStr, locationId: optStr, platform: str, externalStoreId: str, isActive: flag, createdAt: optStr, updatedAt: optStr })
export type DeliveryConnection = z.infer<typeof deliveryConnectionSchema>
export const deliveryConnectionsSchema = z.object({ deliveryPlatformConnections: list(deliveryConnectionSchema) })

export const deliveryMutationSchema = (key: string) =>
  z.object({ [key]: z.object({ ...base, webhookSecret: optStr, connection: deliveryConnectionSchema.partial().nullish() }) })

export const webhookEventsSchema = z.object({
  deliveryWebhookEvents: list(z.object({ id: z.string(), platform: str, externalOrderId: optStr, signatureValid: flag, orderId: optStr, error: optStr, createdAt: optStr }))
})
export type WebhookEvent = z.infer<typeof webhookEventsSchema>['deliveryWebhookEvents'][number]

export const invoiceSchema = z.object({ id: z.string(), orderId: optStr, status: str, satUuid: optStr, errorMessage: optStr, publicUrl: optStr, createdAt: optStr })
export type Invoice = z.infer<typeof invoiceSchema>
export const invoiceForOrderSchema = z.object({ invoiceForOrder: invoiceSchema.nullish().transform((i) => i ?? null) })
export const createInvoiceSchema = z.object({ createInvoice: z.object({ ...base, invoice: invoiceSchema.nullish() }) })
export const customerByRfcSchema = z.object({
  facturamaCustomer: z.object({ rfc: str, name: str, cfdiUse: str, fiscalRegime: str, taxZipCode: str, email: optStr }).nullish().transform((c) => c ?? null)
})
export type SavedCustomer = NonNullable<z.infer<typeof customerByRfcSchema>['facturamaCustomer']>
