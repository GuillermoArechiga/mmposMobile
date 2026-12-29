import { AppError } from '../../../shared/api/errors.ts'
import { gql } from '../../../shared/api/gql.ts'
import { businessResponseSchema, updateBusinessResponseSchema, type Business } from '../schemas.ts'

const BUSINESS = `query Business($id: ID!) { business(id: $id) { id name address language currency deductTaxFromProfit taxRate pricesIncludeTax ticketLogo rolePermissions isActive createdAt updatedAt } }`
const UPDATE = `mutation UpdateBusiness($input: UpdateBusinessInput!) { updateBusiness(input: $input) { success message business { id name address language currency deductTaxFromProfit taxRate pricesIncludeTax isActive } } }`

export const businessService = {
  async get(id: string): Promise<Business | null> {
    return (await gql.request(BUSINESS, { id }, { schema: businessResponseSchema })).business ?? null
  },
  async update(input: Record<string, unknown>) {
    const r = (await gql.request(UPDATE, { input }, { schema: updateBusinessResponseSchema })).updateBusiness
    if (!r.success) throw new AppError('VALIDATION', r.message ?? 'failed', r.message ?? 'failed')
    return r.business
  }
}
