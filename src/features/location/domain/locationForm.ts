import { emptyTaxForm, taxFormFrom, taxInput, validTaxPercent, type TaxFormValues } from '../../../shared/format/taxForm.ts'

/** The web's location form: a name, an optional code and the country (which decides the integrations offered). */
export type LocationFormValues = { name: string; code: string; country: string } & TaxFormValues
export type LocationInput = { name: string; code: string | null; country: string | null; taxRate: number | null; pricesIncludeTax: boolean | null }

export const emptyLocationForm = (): LocationFormValues => ({ name: '', code: '', country: '', ...emptyTaxForm() })

export const formFromLocation = (location: { name: string; code: string | null; country: string | null; taxRate?: number | null; pricesIncludeTax?: boolean | null }): LocationFormValues => ({
  name: location.name,
  code: location.code ?? '',
  country: location.country ?? '',
  ...taxFormFrom(location)
})

const squash = (text: string): string => text.trim().replace(/\s+/g, ' ')

/** Errors are `location` i18n keys (`errors.*`). */
export function validateLocationForm(values: LocationFormValues): Partial<Record<'name' | 'taxPercent', string>> {
  return {
    ...(squash(values.name) ? {} : { name: 'errors.nameRequired' }),
    ...(validTaxPercent(values.taxPercent) ? {} : { taxPercent: 'errors.taxRate' })
  }
}

export const toLocationInput = (values: LocationFormValues): LocationInput => ({
  name: squash(values.name),
  code: squash(values.code) || null,
  country: squash(values.country) || null,
  ...taxInput(values)
})
