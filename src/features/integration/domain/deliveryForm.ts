// Port of mmPosWeb app/deliveryPlatform (platforms.js and the connection forms).

export const PLATFORMS = [
  { value: 'RAPPI', label: 'Rappi', available: true },
  { value: 'DIDI', label: 'Didi Food', available: false },
  { value: 'UBER_EATS', label: 'Uber Eats', available: false }
] as const

export const platformLabel = (value: string): string => PLATFORMS.find((p) => p.value === value)?.label ?? value

const WEBHOOK_PATHS: Record<string, string> = {
  RAPPI: '/webhooks/rappi/orders',
  DIDI: '/webhooks/didi/orders',
  UBER_EATS: '/webhooks/uber-eats/orders'
}

/** Webhooks live on the API host as plain REST routes, not under /graphql. */
export const webhookUrl = (apiUrl: string, platform: string): string => `${apiUrl.replace(/\/+$/, '')}${WEBHOOK_PATHS[platform] ?? ''}`

export type DeliveryFormValues = { locationId: string; externalStoreId: string; clientId: string; clientSecret: string; webhookSecret: string }
export const emptyDeliveryForm = (): DeliveryFormValues => ({ locationId: '', externalStoreId: '', clientId: '', clientSecret: '', webhookSecret: '' })

/** Errors are `deliveryPlatform` i18n keys. On create a location and the platform's store id are required. */
export function validateDeliveryForm(v: DeliveryFormValues, mode: 'create' | 'edit'): Partial<Record<'locationId' | 'externalStoreId', string>> {
  const errors: Partial<Record<'locationId' | 'externalStoreId', string>> = {}
  if (mode === 'create' && !v.locationId) errors.locationId = 'errors.locationRequired'
  if (!v.externalStoreId.trim()) errors.externalStoreId = 'errors.storeIdRequired'
  return errors
}

/** Rappi issues it, so it is only sent when the admin typed one. */
const webhookSecretOf = (v: DeliveryFormValues) => (v.webhookSecret.trim() ? { webhookSecret: v.webhookSecret.trim() } : {})

export function toCreateInput(v: DeliveryFormValues, platform: string, businessId: string | null) {
  return { businessId, locationId: v.locationId, platform, externalStoreId: v.externalStoreId.trim(), credentials: { clientId: v.clientId || null, clientSecret: v.clientSecret || null }, ...webhookSecretOf(v) }
}

/**
 * Only fields the admin actually retyped are sent: the backend merges them onto the existing (decrypted) credentials,
 * so a blank field must not overwrite a value that was never meant to change.
 */
export function toUpdateInput(id: string, v: DeliveryFormValues) {
  const patch: Record<string, string> = {}
  if (v.clientId) patch.clientId = v.clientId
  if (v.clientSecret) patch.clientSecret = v.clientSecret
  return { id, externalStoreId: v.externalStoreId.trim(), ...(Object.keys(patch).length > 0 ? { credentials: patch } : {}), ...webhookSecretOf(v) }
}
