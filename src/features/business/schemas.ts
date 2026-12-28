import { z } from 'zod'
import { flag, optStr, str } from '../../shared/api/schema.ts'

/** Business setting: profit leaves out the tax collected. Missing (older server) means the default, true. */
const deductTax = z
  .union([z.boolean(), z.number(), z.string()])
  .nullish()
  .transform((value) => (value === null || value === undefined ? true : value === true || value === 1 || value === '1' || value === 'true'))

export const businessSchema = z.object({ id: z.string(), name: str, address: optStr, language: optStr, currency: optStr, deductTaxFromProfit: deductTax, taxRate: z.number().nullish(), pricesIncludeTax: z.boolean().nullish(), ticketLogo: optStr, rolePermissions: optStr, isActive: flag, createdAt: optStr, updatedAt: optStr })
export type Business = z.infer<typeof businessSchema>
export const businessResponseSchema = z.object({ business: businessSchema.nullish() })
export const updateBusinessResponseSchema = z.object({ updateBusiness: z.object({ success: z.boolean(), message: optStr, business: businessSchema.partial().nullish() }) })
