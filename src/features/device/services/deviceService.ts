import { gql } from '../../../shared/api/gql.ts'
import { devicesResponseSchema, type Device } from '../schemas.ts'

const DEVICES = `query Devices { devices { id name type locationId posType isActive } }`

export const deviceService = {
  async list(): Promise<Device[]> {
    return (await gql.request(DEVICES, {}, { schema: devicesResponseSchema })).devices
  }
}
