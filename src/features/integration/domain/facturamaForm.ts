export type Environment = 'SANDBOX' | 'PRODUCTION'

export type FacturamaFormValues = { locationId: string; environment: Environment; expeditionPlace: string; user: string; password: string }

export const emptyFacturamaForm = (): FacturamaFormValues => ({ locationId: '', environment: 'PRODUCTION', expeditionPlace: '', user: '', password: '' })

/** Production vs sandbox is a business-wide risk decision (real vs test stamps): only the platform's super admin picks it. */
export const canChooseEnvironment = (role: string | null | undefined): boolean => role === 'SUPER_ADMIN'

/** Errors are `facturama` i18n keys. On create everything is required; on edit credentials are optional but only as a pair. */
export function validateFacturamaForm(v: FacturamaFormValues, mode: 'create' | 'edit'): Partial<Record<'locationId' | 'expeditionPlace' | 'credentials', string>> {
  const errors: Partial<Record<'locationId' | 'expeditionPlace' | 'credentials', string>> = {}
  if (mode === 'create' && !v.locationId) errors.locationId = 'errors.locationRequired'
  if (!v.expeditionPlace.trim()) errors.expeditionPlace = 'errors.expeditionPlaceRequired'
  else if (!/^\d{5}$/.test(v.expeditionPlace.trim())) errors.expeditionPlace = 'errors.zipCodeInvalid'
  if (mode === 'create') {
    if (!v.user.trim() || !v.password) errors.credentials = 'errors.credentialsRequired'
  } else if (Boolean(v.user.trim()) !== Boolean(v.password)) {
    // The backend does not merge partial credential updates: sending half would wipe the other half.
    errors.credentials = 'errors.credentialsBothRequired'
  }
  return errors
}

export function toCreateInput(v: FacturamaFormValues, businessId: string | null, allowEnvironment: boolean) {
  return { businessId, locationId: v.locationId, ...(allowEnvironment ? { environment: v.environment } : {}), expeditionPlace: v.expeditionPlace.trim(), credentials: { user: v.user.trim(), password: v.password } }
}

export function toUpdateInput(id: string, v: FacturamaFormValues, allowEnvironment: boolean) {
  const hasCredentials = Boolean(v.user.trim() && v.password)
  return {
    id,
    ...(allowEnvironment ? { environment: v.environment } : {}),
    expeditionPlace: v.expeditionPlace.trim(),
    ...(hasCredentials ? { credentials: { user: v.user.trim(), password: v.password } } : {})
  }
}
