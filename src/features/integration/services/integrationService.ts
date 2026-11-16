import { AppError } from '../../../shared/api/errors.ts'
import { gql } from '../../../shared/api/gql.ts'
import { deviceService } from '../../device/services/deviceService.ts'
import {
  deliveryConnectionsSchema,
  deviceAssignmentSchema,
  facturamaConnectionsResponseSchema,
  facturamaMutationSchema,
  integrationDevicesSchema,
  type FacturamaConnection
} from '../schemas.ts'

const CONNECTION = 'id businessId locationId environment expeditionPlace isActive createdAt updatedAt'
const CONNECTIONS = `query FacturamaConnections($businessId: ID) { facturamaConnections(businessId: $businessId) { ${CONNECTION} } }`
const CREATE = `mutation CreateFacturamaConnection($input: CreateFacturamaConnectionInput!) { createFacturamaConnection(input: $input) { success message connection { ${CONNECTION} } } }`
const UPDATE = `mutation UpdateFacturamaConnection($input: UpdateFacturamaConnectionInput!) { updateFacturamaConnection(input: $input) { success message connection { ${CONNECTION} } } }`
const DEACTIVATE = `mutation DeactivateFacturamaConnection($id: ID!) { deactivateFacturamaConnection(id: $id) { success message connection { id isActive } } }`
const INTEGRATION_DEVICES = `query IntegrationDevices($integrationId: ID!) { integrationDevices(integrationId: $integrationId) { id name } }`
const ASSIGN = `mutation AssignDeviceIntegration($deviceId: ID!, $integrationId: ID!) { assignDeviceIntegration(deviceId: $deviceId, integrationId: $integrationId) { success message } }`
const UNASSIGN = `mutation UnassignDeviceIntegration($deviceId: ID!, $type: IntegrationType!) { unassignDeviceIntegration(deviceId: $deviceId, type: $type) { success message } }`
const DELIVERY = `query DeliveryPlatformConnections { deliveryPlatformConnections { id platform locationId isActive } }`

function ensure(r: { success: boolean; message: string | null }): void {
  if (!r.success) throw new AppError('VALIDATION', r.message ?? 'failed', r.message ?? 'failed')
}

export const integrationService = {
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
  async rappiConnectionCount(): Promise<number> {
    const r = await gql.request(DELIVERY, {}, { schema: deliveryConnectionsSchema })
    return r.deliveryPlatformConnections.filter((c) => c.platform === 'RAPPI').length
  },
  devices: deviceService.list
}
