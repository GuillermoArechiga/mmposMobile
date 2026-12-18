import { normalizeLanguage } from '../../../i18n/language.ts'

export type BusinessFormValues = { name: string; address: string; language: string; currency: string; deductTaxFromProfit: boolean }

export const formFromBusiness = (b: { name: string; address: string | null; language: string | null; currency: string | null; deductTaxFromProfit?: boolean }): BusinessFormValues => ({
  name: b.name,
  address: b.address ?? '',
  language: normalizeLanguage(b.language) ?? 'en',
  currency: b.currency || 'USD',
  deductTaxFromProfit: b.deductTaxFromProfit ?? true
})

/** The web only requires a name; language and currency are choices from fixed lists. Errors are `business` i18n keys. */
export function validateBusinessForm(values: BusinessFormValues): Partial<Record<'name', string>> {
  return values.name.trim() ? {} : { name: 'errors.nameRequired' }
}

export const toBusinessInput = (id: string, v: BusinessFormValues) => ({
  id,
  name: v.name.trim(),
  address: v.address.trim() || null,
  language: v.language,
  currency: v.currency,
  deductTaxFromProfit: v.deductTaxFromProfit
})
