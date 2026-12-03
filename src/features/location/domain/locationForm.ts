/** The web's location form: a name and an optional code. */
export type LocationFormValues = { name: string; code: string }

export const emptyLocationForm = (): LocationFormValues => ({ name: '', code: '' })

export const formFromLocation = (location: { name: string; code: string | null }): LocationFormValues => ({
  name: location.name,
  code: location.code ?? ''
})

const squash = (text: string): string => text.trim().replace(/\s+/g, ' ')

/** Errors are `location` i18n keys (`errors.*`). */
export function validateLocationForm(values: LocationFormValues): Partial<Record<'name', string>> {
  return squash(values.name) ? {} : { name: 'errors.nameRequired' }
}

export const toLocationInput = (values: LocationFormValues): { name: string; code: string | null } => ({
  name: squash(values.name),
  code: squash(values.code) || null
})
