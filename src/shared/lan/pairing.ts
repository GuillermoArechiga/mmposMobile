import { AppError } from '../api/errors.ts'

export type MainHealth = { name: string; posType: string | null; apiVersion: number; /** Which main it is: its address can end up in another one's hands. */ deviceId: string | null }

/** The handheld (mobile POS) needs the main's staff sessions (D19): LAN API version 2. */
export const HANDHELD_MIN_API_VERSION = 2
/** The kitchen display needs the main's kitchen role, stations and taking orders (D21, D23): LAN API version 5. */
export const KITCHEN_MIN_API_VERSION = 9
/** The secondary display needs the main's display role and /display/customer (D22): LAN API version 4. */
export const DISPLAY_MIN_API_VERSION = 4

/** Quick inventory needs the main's inventory role (D29): LAN API version 7. */
export const INVENTORY_MIN_API_VERSION = 7

/** What a phone is being set up as; the main refuses a PIN made for another kind. */
export type PairingKind = 'handheld' | 'inventory' | 'kitchen' | 'display'

type HealthBody = { ok?: boolean; deviceId?: string; deviceName?: string; posType?: string | null; role?: string; apiVersion?: number }
type PairBody = { ok?: boolean; token?: string; error?: string }

const TIMEOUT_MS = 8_000

async function post(url: string, init: RequestInit, fetchImpl: typeof fetch): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    return await fetchImpl(url, { ...init, signal: controller.signal })
  } catch (err) {
    const aborted = err instanceof Error && err.name === 'AbortError'
    throw new AppError(aborted ? 'TIMEOUT' : 'NETWORK', err instanceof Error ? err.message : String(err))
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Is there a main device at this address? Returns its name, so people can confirm. A linked phone passes its `token`,
 * so the main counts it as connected even while its screen asks for nothing else.
 */
export async function fetchMainHealth(url: string, fetchImpl: typeof fetch = fetch, token?: string | null): Promise<MainHealth> {
  const res = await post(`${url}/health`, { method: 'GET', ...(token ? { headers: { 'x-local-token': token } } : {}) }, fetchImpl)
  let body: HealthBody
  try {
    body = (await res.json()) as HealthBody
  } catch {
    throw new AppError('SERVER', 'health: not JSON')
  }
  if (!res.ok || body.ok !== true || body.role !== 'main_server') {
    throw new AppError('SERVER', 'not a mmPos main device')
  }
  return { name: body.deviceName || 'Main POS', posType: body.posType ?? null, apiVersion: typeof body.apiVersion === 'number' ? body.apiVersion : 1, deviceId: body.deviceId && body.deviceId !== 'unknown' ? body.deviceId : null }
}

/**
 * Links this phone to the main with the one-time PIN an admin generated there.
 * The PIN — not this app — decides the role (manager, terminal...).
 */
export async function pairWithMain(input: { url: string; pin: string; deviceId: string; deviceName: string; wants?: PairingKind }, fetchImpl: typeof fetch = fetch): Promise<{ token: string }> {
  const res = await post(
    `${input.url}/pair`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      // `client` lets the main refuse a PIN made for a till or display (a computer) instead of linking the phone.
      body: JSON.stringify({ pin: input.pin, deviceId: input.deviceId, deviceName: input.deviceName, client: 'mobile', ...(input.wants ? { wants: input.wants } : {}) })
    },
    fetchImpl
  )
  let body: PairBody
  try {
    body = (await res.json()) as PairBody
  } catch {
    throw new AppError('SERVER', 'pair: not JSON')
  }
  if (res.status === 401 || body.error === 'INVALID_PIN') throw new AppError('INVALID_PIN')
  if (body.error === 'PIN_FOR_COMPUTER') throw new AppError('PIN_FOR_COMPUTER')
  if (body.error === 'PIN_WRONG_KIND') throw new AppError('PIN_WRONG_KIND')
  if (res.status === 409) throw new AppError('MAIN_SUPERSEDED')
  if (!res.ok || !body.ok || !body.token) throw new AppError('SERVER', `pair: HTTP ${res.status}`)
  return { token: body.token }
}

/** Random RFC 4122 v4 id from a byte source (injectable for tests). */
export function generateDeviceId(randomBytes: (n: number) => Uint8Array): string {
  const b = randomBytes(16)
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const hex = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

/**
 * Changes what this linked phone is on the main (its role), keeping the link. A main older than LAN API 6 cannot
 * (MAIN_TOO_OLD).
 */
export async function requestRole(input: { url: string; token: string; wants: PairingKind }, fetchImpl: typeof fetch = fetch): Promise<void> {
  const res = await post(`${input.url}/role`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-local-token': input.token }, body: JSON.stringify({ wants: input.wants }) }, fetchImpl)
  if (res.status === 401) throw new AppError('UNLINKED')
  if (res.status === 403) throw new AppError('FORBIDDEN', 'role')
  if (res.status === 404) throw new AppError('MAIN_TOO_OLD', 'no /role')
  if (!res.ok) throw new AppError('SERVER', `role: HTTP ${res.status}`)
}
