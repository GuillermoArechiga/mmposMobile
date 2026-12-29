// COPY of mmPosApp/src/main/lib/facturamaInvoice.js (npm run engine). Do not edit here.
import { ConfigService } from '../db/services/config.service.js'
import { SyncService } from '../db/services/sync.service.js'
import { graphqlRequest } from '../../../platform/graphqlClient.js'
import { restRequest } from '../../../platform/restClient.js'

// How long a "is Facturama active for this location" answer is trusted
// before re-checking. Kept short enough that turning the feature on/off
// server-side takes effect the same shift, long enough that most receipt
// prints never pay for a network round trip at all.
const ACTIVE_CACHE_TTL_MS = 10 * 60 * 1000

// Printing must never stall waiting on the network — these bound the total
// extra latency a receipt print can incur when the QR feature is in play.
// If either step is still running past its budget, the ticket prints
// without a QR rather than making the cashier (and the customer behind
// them) wait on a slow or half-dead connection.
const SYNC_TIMEOUT_MS = 3000
const QUERY_TIMEOUT_MS = 2500
const CONNECTIONS_TIMEOUT_MS = 2500

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Timed out')), ms)
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (err) => {
        clearTimeout(timer)
        reject(err)
      }
    )
  })
}

const CONNECTIONS_QUERY = `
  query FacturamaConnections($businessId: ID) {
    facturamaConnections(businessId: $businessId) {
      id
      locationId
      isActive
    }
    deviceIntegration(type: FACTURAMA_MX) {
      id
      isActive
    }
  }
`

const INVOICE_FOR_ORDER_QUERY = `
  query InvoiceForOrder($orderId: ID!) {
    invoiceForOrder(orderId: $orderId) {
      id
      status
      publicUrl
      publicExpiresAt
    }
  }
`

// The page also retries one that failed, and gives the files of one already made.
const SCANNABLE = ['PENDING', 'ERROR', 'STAMPED']

function cacheKeyFor(locationId) {
  return `facturama_active_${locationId}`
}

async function fetchIsActive(locationId) {
  const token = ConfigService.getAccessToken()
  if (!token) return false

  const data = await withTimeout(
    graphqlRequest({ query: CONNECTIONS_QUERY, variables: {}, token }),
    CONNECTIONS_TIMEOUT_MS
  )
  const connections = data?.facturamaConnections ?? []
  const hasLocationConnection = connections.some((c) => c.locationId === locationId && c.isActive)
  // A device-level override (set in Settings > Device) always wins over the
  // order's own location — e.g. a shared/roaming device that should always
  // invoice through one specific Mexican entity regardless of where it rings
  // orders up. See facturama.service.js#resolveStampingConnection.
  const hasDeviceOverride = Boolean(data?.deviceIntegration?.isActive)
  return hasLocationConnection || hasDeviceOverride
}

// Cached, TTL-based, never throws — an offline/slow check falls back to the
// last known answer (or false if there has never been a successful check).
export async function isFacturamaActiveForLocation(locationId) {
  if (!locationId) return false

  const cacheKey = cacheKeyFor(locationId)
  let cached = null
  try {
    const raw = ConfigService.get(cacheKey)
    cached = raw ? JSON.parse(raw) : null
  } catch {
    cached = null
  }

  const isStale = !cached || Date.now() - new Date(cached.checkedAt).getTime() > ACTIVE_CACHE_TTL_MS
  if (!isStale) return cached.active

  try {
    const active = await fetchIsActive(locationId)
    ConfigService.set(cacheKey, JSON.stringify({ active, checkedAt: new Date().toISOString() }))
    return active
  } catch {
    return cached?.active ?? false
  }
}

// Best-effort: pushes this order up (so the backend has a chance to create
// its Invoice/publicToken row) then looks up the invoice's public URL.
// Answers { url, expiresAt }: expiresAt is the last moment the customer can
// create the invoice, null once it is made (its files stay there).
// Returns null on ANY failure — offline, slow, no connection configured,
// order not yet eligible, etc. — so the caller can always just skip the QR.
export async function getPublicInvoiceForOrder(orderId) {
  try {
    const token = ConfigService.getAccessToken()
    if (!token) return null

    await withTimeout(
      SyncService.uploadWithParents({ table: 'order', token, restRequest }),
      SYNC_TIMEOUT_MS
    )

    const data = await withTimeout(
      graphqlRequest({ query: INVOICE_FOR_ORDER_QUERY, variables: { orderId }, token }),
      QUERY_TIMEOUT_MS
    )
    const invoice = data?.invoiceForOrder
    if (!invoice?.publicUrl || !SCANNABLE.includes(invoice.status)) return null

    const expiresAt = invoice.status === 'STAMPED' ? null : invoice.publicExpiresAt
    if (expiresAt && new Date(expiresAt) < new Date()) return null
    return { url: invoice.publicUrl, expiresAt }
  } catch {
    return null
  }
}
