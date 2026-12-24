/** The web's location form: a name, an optional code and the country (which decides the integrations offered). */
export type LocationFormValues = { name: string; code: string; country: string }
export type LocationInput = { name: string; code: string | null; country: string | null }

export const emptyLocationForm = (): LocationFormValues => ({ name: '', code: '', country: '' })

export const formFromLocation = (location: { name: string; code: string | null; country: string | null }): LocationFormValues => ({
  name: location.name,
  code: location.code ?? '',
  country: location.country ?? ''
})

const squash = (text: string): string => text.trim().replace(/\s+/g, ' ')

/** Errors are `location` i18n keys (`errors.*`). */
export function validateLocationForm(values: LocationFormValues): Partial<Record<'name', string>> {
  return squash(values.name) ? {} : { name: 'errors.nameRequired' }
}

export const toLocationInput = (values: LocationFormValues): LocationInput => ({
  name: squash(values.name),
  code: squash(values.code) || null,
  country: squash(values.country) || null
})
