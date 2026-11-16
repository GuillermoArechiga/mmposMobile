export type LocationFormValues = {
  name: string
  code: string
  address: string
  city: string
  state: string
  zipCode: string
  country: string
  phone: string
}

export const emptyLocationForm = (): LocationFormValues => ({
  name: '',
  code: '',
  address: '',
  city: '',
  state: '',
  zipCode: '',
  country: '',
  phone: ''
})

type LocationLike = Partial<Record<keyof LocationFormValues, string | null>>
export const formFromLocation = (location: LocationLike): LocationFormValues => ({
  name: location.name ?? '',
  code: location.code ?? '',
  address: location.address ?? '',
  city: location.city ?? '',
  state: location.state ?? '',
  zipCode: location.zipCode ?? '',
  country: location.country ?? '',
  phone: location.phone ?? ''
})

const squash = (text: string): string => text.trim().replace(/\s+/g, ' ')

/** Errors are `settings` i18n keys. Names and codes are unique per business (the main enforces it too). */
export function validateLocationForm(
  values: LocationFormValues,
  existing: readonly { id: string; name: string; code: string | null }[],
  editingId: string | null
): Partial<Record<'name' | 'code', string>> {
  const errors: Partial<Record<'name' | 'code', string>> = {}
  const name = squash(values.name)
  if (!name) errors.name = 'locationNameRequired'
  else if (existing.some((l) => l.id !== editingId && l.name.trim().toLowerCase() === name.toLowerCase())) {
    errors.name = 'locationNameTaken'
  }
  const code = squash(values.code)
  if (code && existing.some((l) => l.id !== editingId && (l.code ?? '').trim().toLowerCase() === code.toLowerCase())) {
    errors.code = 'locationCodeTaken'
  }
  return errors
}

export function toLocationPayload(values: LocationFormValues, id?: string): Record<string, unknown> {
  const text = (value: string) => squash(value) || null
  return {
    ...(id ? { id } : {}),
    name: squash(values.name),
    code: text(values.code),
    address: text(values.address),
    city: text(values.city),
    state: text(values.state),
    zipCode: text(values.zipCode),
    country: text(values.country),
    phone: text(values.phone)
  }
}
