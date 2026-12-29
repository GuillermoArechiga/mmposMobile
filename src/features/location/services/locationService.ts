import { AppError } from '../../../shared/api/errors.ts'
import { gql } from '../../../shared/api/gql.ts'
import type { LocationInput } from '../domain/locationForm.ts'
import type { MainLocationInput } from '../domain/mainLocationForm.ts'
import {
  createLocationResponseSchema,
  disableLocationResponseSchema,
  enableLocationResponseSchema,
  locationsResponseSchema,
  updateLocationResponseSchema,
  type Location
} from '../schemas.ts'

const FIELDS = 'id businessId name code isActive address city state country phone taxRate pricesIncludeTax createdAt updatedAt'

const LOCATIONS = `query Locations { locations { ${FIELDS} } }`
const CREATE = `mutation CreateLocation($input: CreateLocationInput!) { createLocation(input: $input) { success message location { id name code isActive } } }`
const UPDATE = `mutation UpdateLocation($input: UpdateLocationInput!) { updateLocation(input: $input) { success message location { id name code isActive } } }`
const ENABLE = `mutation EnableLocation($id: ID!) { enableLocation(id: $id) { success message location { id isActive } } }`
const DISABLE = `mutation DisableLocation($id: ID!) { disableLocation(id: $id) { success message location { id isActive } } }`

function ensure(result: { success: boolean; message: string | null }): void {
  if (!result.success) throw new AppError('VALIDATION', result.message ?? 'failed', result.message ?? 'failed')
}

export const locationService = {
  async list(): Promise<Location[]> {
    return (await gql.request(LOCATIONS, {}, { schema: locationsResponseSchema })).locations
  },
  async create(input: LocationInput | MainLocationInput): Promise<void> {
    ensure((await gql.request(CREATE, { input }, { schema: createLocationResponseSchema })).createLocation)
  },
  async update(input: { id: string } & (LocationInput | MainLocationInput)): Promise<void> {
    ensure((await gql.request(UPDATE, { input }, { schema: updateLocationResponseSchema })).updateLocation)
  },
  async setActive(id: string, active: boolean): Promise<void> {
    if (active) ensure((await gql.request(ENABLE, { id }, { schema: enableLocationResponseSchema })).enableLocation)
    else ensure((await gql.request(DISABLE, { id }, { schema: disableLocationResponseSchema })).disableLocation)
  }
}
