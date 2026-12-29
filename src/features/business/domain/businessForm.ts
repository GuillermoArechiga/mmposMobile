import { normalizeLanguage } from '../../../i18n/language.ts'
import { taxFormFrom, taxInput, validTaxPercent, type TaxFormValues } from '../../../shared/format/taxForm.ts'

export type BusinessFormValues = {
  name: string
  address: string
  language: string
  currency: string
  deductTaxFromProfit: boolean
  /** Only once it is changed: the copy on this phone may be older than the server's. */
  ticketLogo?: string | null
} & TaxFormValues

export const formFromBusiness = (b: { name: string; address: string | null; language: string | null; currency: string | null; deductTaxFromProfit?: boolean; taxRate?: number | null; pricesIncludeTax?: boolean | null }): BusinessFormValues => ({
  name: b.name,
  address: b.address ?? '',
  language: normalizeLanguage(b.language) ?? 'en',
  currency: b.currency || 'USD',
  deductTaxFromProfit: b.deductTaxFromProfit ?? true,
  ...taxFormFrom(b)
})

/** The web only requires a name; language and currency are choices from fixed lists. Errors are `business` i18n keys. */
export function validateBusinessForm(values: BusinessFormValues): Partial<Record<'name' | 'taxPercent', string>> {
  return {
    ...(values.name.trim() ? {} : { name: 'errors.nameRequired' }),
    ...(validTaxPercent(values.taxPercent) ? {} : { taxPercent: 'errors.taxRate' })
  }
}

export const toBusinessInput = (id: string, v: BusinessFormValues) => ({
  id,
  name: v.name.trim(),
  address: v.address.trim() || null,
  language: v.language,
  currency: v.currency,
  deductTaxFromProfit: v.deductTaxFromProfit,
  ...taxInput(v),
  ...(v.ticketLogo === undefined ? {} : { ticketLogo: v.ticketLogo })
})
