import { AppError } from '../../../shared/api/errors.ts'
import { gql } from '../../../shared/api/gql.ts'
import { deviceService } from '../../device/services/deviceService.ts'
import {
  createInvoiceSchema,
  customerByRfcSchema,
  deliveryConnectionsSchema,
  invoiceForOrderSchema,
  type Invoice,
  type SavedCustomer,
  deliveryMutationSchema,
  webhookEventsSchema,
  type DeliveryConnection,
  type WebhookEvent,
  deviceAssignmentSchema,
  facturamaAccountResponseSchema,
  facturamaConnectionsResponseSchema,
  facturamaLinksSchema,
  facturamaMutationSchema,
  integrationCountriesSchema,
  integrationDevicesSchema,
  type FacturamaAccount,
  type FacturamaConnection,
  type FacturamaLinks
} from '../schemas.ts'

const CONNECTION = 'id businessId locationId environment expeditionPlace isActive storeUrl createdAt updatedAt'
const CONNECTIONS = `query FacturamaConnections($businessId: ID) { facturamaConnections(businessId: $businessId) { ${CONNECTION} } }`
const CREATE = `mutation CreateFacturamaConnection($input: CreateFacturamaConnectionInput!) { createFacturamaConnection(input: $input) { success message connection { ${CONNECTION} } } }`
const UPDATE = `mutation UpdateFacturamaConnection($input: UpdateFacturamaConnectionInput!) { updateFacturamaConnection(input: $input) { success message connection { ${CONNECTION} } } }`
const DEACTIVATE = `mutation DeactivateFacturamaConnection($id: ID!) { deactivateFacturamaConnection(id: $id) { success message connection { id isActive } } }`
const COUNTRIES = 'query IntegrationCountries { integrationCountries }'
const LINKS = 'query FacturamaLinks { facturamaLinks { registerUrl pricesUrl } }'
const ACCOUNT = 'query FacturamaAccount($connectionId: ID!) { facturamaAccount(connectionId: $connectionId) { success message account { rfc taxName plan remainingFolios expiresAt } } }'
const INTEGRATION_DEVICES = `query IntegrationDevices($integrationId: ID!) { integrationDevices(integrationId: $integrationId) { id name } }`
const ASSIGN = `mutation AssignDeviceIntegration($deviceId: ID!, $integrationId: ID!) { assignDeviceIntegration(deviceId: $deviceId, integrationId: $integrationId) { success message } }`
const UNASSIGN = `mutation UnassignDeviceIntegration($deviceId: ID!, $type: IntegrationType!) { unassignDeviceIntegration(deviceId: $deviceId, type: $type) { success message } }`
const INVOICE_FIELDS = 'id orderId status satUuid errorMessage publicUrl createdAt'
const INVOICE_FOR_ORDER = `query InvoiceForOrder($orderId: ID!) { invoiceForOrder(orderId: $orderId) { ${INVOICE_FIELDS} } }`
const CREATE_INVOICE = `mutation CreateInvoice($orderId: ID!, $receiver: InvoiceReceiverInput) { createInvoice(orderId: $orderId, receiver: $receiver) { success message invoice { ${INVOICE_FIELDS} } } }`
const CUSTOMER_BY_RFC = `query FacturamaCustomer($rfc: String!) { facturamaCustomer(rfc: $rfc) { rfc name cfdiUse fiscalRegime taxZipCode email } }`
const DELIVERY_FIELDS = 'id businessId locationId platform externalStoreId isActive createdAt updatedAt'
const DELIVERY = `query DeliveryPlatformConnections($businessId: ID) { deliveryPlatformConnections(businessId: $businessId) { ${DELIVERY_FIELDS} } }`
const DELIVERY_EVENTS = `query DeliveryWebhookEvents($connectionId: ID!) { deliveryWebhookEvents(connectionId: $connectionId) { id platform externalOrderId signatureValid orderId error createdAt } }`
const DELIVERY_CREATE = `mutation CreateDeliveryPlatformConnection($input: CreateDeliveryPlatformConnectionInput!) { createDeliveryPlatformConnection(input: $input) { success message webhookSecret connection { ${DELIVERY_FIELDS} } } }`
const DELIVERY_UPDATE = `mutation UpdateDeliveryPlatformConnection($input: UpdateDeliveryPlatformConnectionInput!) { updateDeliveryPlatformConnection(input: $input) { success message connection { ${DELIVERY_FIELDS} } } }`
const DELIVERY_DEACTIVATE = `mutation DeactivateDeliveryPlatformConnection($id: ID!) { deactivateDeliveryPlatformConnection(id: $id) { success message connection { id isActive } } }`
const DELIVERY_REGENERATE = `mutation RegenerateDeliveryPlatformWebhookSecret($id: ID!) { regenerateDeliveryPlatformWebhookSecret(id: $id) { success message webhookSecret connection { ${DELIVERY_FIELDS} } } }`

function ensure(r: { success: boolean; message: string | null }): void {
  if (!r.success) throw new AppError('VALIDATION', r.message ?? 'failed', r.message ?? 'failed')
}

export const integrationService = {
  async countries(): Promise<string[]> {
    return (await gql.request(COUNTRIES, {}, { schema: integrationCountriesSchema })).integrationCountries
  },
  async facturamaLinks(): Promise<FacturamaLinks> {
    return (await gql.request(LINKS, {}, { schema: facturamaLinksSchema })).facturamaLinks
  },
  /** Live from Facturama: the tax profile and the folios ("timbres") left. */
  async facturamaAccount(connectionId: string): Promise<FacturamaAccount> {
    const r = (await gql.request(ACCOUNT, { connectionId }, { schema: facturamaAccountResponseSchema })).facturamaAccount
    ensure(r)
    if (!r.account) throw new AppError('VALIDATION', 'failed', null)
    return r.account
  },
  async facturamaConnections(): Promise<FacturamaConnection[]> {
    return (await gql.request(CONNECTIONS, {}, { schema: facturamaConnectionsResponseSchema })).facturamaConnections
  },
  async createFacturama(input: Record<string, unknown>): Promise<void> {
    ensure((await gql.request(CREATE, { input }, { schema: facturamaMutationSchema('createFacturamaConnection') })).createFacturamaConnection)
  },
  async updateFacturama(input: Record<string, unknown>): Promise<void> {
    ensure((await gql.request(UPDATE, { input }, { schema: facturamaMutationSchema('updateFacturamaConnection') })).updateFacturamaConnection)
  },
  /** Turning the account on goes through update; turning it off has its own mutation (as on the web). */
  async setFacturamaActive(id: string, active: boolean): Promise<void> {
    if (active) return integrationService.updateFacturama({ id, isActive: true })
    ensure((await gql.request(DEACTIVATE, { id }, { schema: facturamaMutationSchema('deactivateFacturamaConnection') })).deactivateFacturamaConnection)
  },
  async assignedDevices(integrationId: string) {
    return (await gql.request(INTEGRATION_DEVICES, { integrationId }, { schema: integrationDevicesSchema })).integrationDevices
  },
  async assignDevice(deviceId: string, integrationId: string): Promise<void> {
    ensure((await gql.request(ASSIGN, { deviceId, integrationId }, { schema: deviceAssignmentSchema('assignDeviceIntegration') })).assignDeviceIntegration)
  },
  async unassignDevice(deviceId: string): Promise<void> {
    ensure((await gql.request(UNASSIGN, { deviceId, type: 'FACTURAMA_MX' }, { schema: deviceAssignmentSchema('unassignDeviceIntegration') })).unassignDeviceIntegration)
  },
  async invoiceForOrder(orderId: string): Promise<Invoice | null> {
    return (await gql.request(INVOICE_FOR_ORDER, { orderId }, { schema: invoiceForOrderSchema })).invoiceForOrder
  },
  async createInvoice(orderId: string, receiver: Record<string, string | null> | null): Promise<Invoice | null> {
    const r = (await gql.request(CREATE_INVOICE, { orderId, receiver }, { schema: createInvoiceSchema })).createInvoice
    ensure(r)
    return r.invoice ?? null
  },
  /** Saved billing data for an RFC (autofill); null when there is none or the lookup fails. */
  async customerByRfc(rfc: string): Promise<SavedCustomer | null> {
    try {
      return (await gql.request(CUSTOMER_BY_RFC, { rfc }, { schema: customerByRfcSchema })).facturamaCustomer
    } catch {
      return null
    }
  },
  async deliveryConnections(): Promise<DeliveryConnection[]> {
    return (await gql.request(DELIVERY, {}, { schema: deliveryConnectionsSchema })).deliveryPlatformConnections
  },
  async rappiConnectionCount(): Promise<number> {
    return (await integrationService.deliveryConnections()).filter((c) => c.platform === 'RAPPI').length
  },
  /** Returns the webhook secret: the backend shows it only in this response. */
  async createDelivery(input: Record<string, unknown>): Promise<{ platform: string; webhookSecret: string }> {
    const r = (await gql.request(DELIVERY_CREATE, { input }, { schema: deliveryMutationSchema('createDeliveryPlatformConnection') })).createDeliveryPlatformConnection
    ensure(r)
    return { platform: r.connection?.platform ?? String(input.platform ?? ''), webhookSecret: r.webhookSecret ?? '' }
  },
  async updateDelivery(input: Record<string, unknown>): Promise<void> {
    ensure((await gql.request(DELIVERY_UPDATE, { input }, { schema: deliveryMutationSchema('updateDeliveryPlatformConnection') })).updateDeliveryPlatformConnection)
  },
  async setDeliveryActive(id: string, active: boolean): Promise<void> {
    if (active) return integrationService.updateDelivery({ id, isActive: true })
    ensure((await gql.request(DELIVERY_DEACTIVATE, { id }, { schema: deliveryMutationSchema('deactivateDeliveryPlatformConnection') })).deactivateDeliveryPlatformConnection)
  },
  async regenerateSecret(id: string): Promise<string> {
    const r = (await gql.request(DELIVERY_REGENERATE, { id }, { schema: deliveryMutationSchema('regenerateDeliveryPlatformWebhookSecret') })).regenerateDeliveryPlatformWebhookSecret
    ensure(r)
    return r.webhookSecret ?? ''
  },
  async webhookEvents(connectionId: string): Promise<WebhookEvent[]> {
    return (await gql.request(DELIVERY_EVENTS, { connectionId }, { schema: webhookEventsSchema })).deliveryWebhookEvents
  },
  devices: deviceService.list
}
