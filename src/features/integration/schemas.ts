import { z } from 'zod'
import { flag, list, nullableNum, optStr, str } from '../../shared/api/schema.ts'

export const facturamaConnectionSchema = z.object({
  id: z.string(),
  businessId: optStr,
  locationId: optStr,
  environment: str,
  expeditionPlace: str,
  isActive: flag,
  /** Where to buy more stamps. */
  storeUrl: optStr,
  rfc: optStr,
  legalName: optStr,
  needsKey: flag,
  createdAt: optStr,
  updatedAt: optStr
})
export type FacturamaConnection = z.infer<typeof facturamaConnectionSchema>
export const facturamaConnectionsResponseSchema = z.object({ facturamaConnections: list(facturamaConnectionSchema) })

export const integrationCountriesSchema = z.object({ integrationCountries: list(z.string()) })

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
  z.object({ [key]: z.object({ ...base, connection: deliveryConnectionSchema.partial().nullish() }) })

export const webhookEventsSchema = z.object({
  deliveryWebhookEvents: list(z.object({ id: z.string(), platform: str, externalOrderId: optStr, signatureValid: flag, orderId: optStr, error: optStr, createdAt: optStr }))
})
export type WebhookEvent = z.infer<typeof webhookEventsSchema>['deliveryWebhookEvents'][number]

export const invoiceSchema = z.object({ id: z.string(), orderId: optStr, status: str, satUuid: optStr, errorMessage: optStr, publicUrl: optStr, createdAt: optStr, customer: z.object({ email: optStr }).nullish().transform((c) => c ?? null) })
export type Invoice = z.infer<typeof invoiceSchema>
export const invoiceForOrderSchema = z.object({ invoiceForOrder: invoiceSchema.nullish().transform((i) => i ?? null) })
export const createInvoiceSchema = z.object({ createInvoice: z.object({ ...base, invoice: invoiceSchema.nullish() }) })
const savedCustomerSchema = z.object({ rfc: str, name: str, cfdiUse: str, fiscalRegime: str, taxZipCode: str, email: optStr })
export const customerByRfcSchema = z.object({ facturamaCustomer: savedCustomerSchema.nullish().transform((c) => c ?? null) })
export const customersSchema = z.object({ facturamaCustomers: list(savedCustomerSchema) })
export const invoicesForOrdersSchema = z.object({ invoicesForOrders: list(z.object({ orderId: z.string(), status: str })) })
export const sendInvoiceSchema = z.object({ sendInvoice: z.object(base) })
export type SavedCustomer = NonNullable<z.infer<typeof customerByRfcSchema>['facturamaCustomer']>
