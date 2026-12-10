import { normalizeLanguage } from '../../../i18n/language.ts'

/** The currencies the web offers (mmPosWeb business/components/BusinessEdit.jsx). */
export const CURRENCIES = [
  ['USD', 'US Dollar'], ['MXN', 'Mexican Peso'], ['EUR', 'Euro'], ['GBP', 'British Pound'], ['CAD', 'Canadian Dollar'], ['BRL', 'Brazilian Real'],
  ['COP', 'Colombian Peso'], ['PEN', 'Peruvian Sol'], ['ARS', 'Argentine Peso'], ['CLP', 'Chilean Peso'], ['GTQ', 'Guatemalan Quetzal'],
  ['HNL', 'Honduran Lempira'], ['NIO', 'Nicaraguan Córdoba'], ['CRC', 'Costa Rican Colón'], ['DOP', 'Dominican Peso'], ['BOB', 'Bolivian Boliviano'], ['UYU', 'Uruguayan Peso']
] as const
export const isCurrency = (code: string): boolean => CURRENCIES.some(([c]) => c === code)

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
