// COPY of mmPosApp/src/main/db/services/mainDevice.service.js (npm run engine). Do not edit here.
/**
 * One MAIN POS per location (backend: /devices/main, DeviceMainService).
 *
 * A device configured as `main_server` keeps the location's local database.
 * A second main at the same location would start a separate local database
 * selling side by side, so the backend refuses it (409 MAIN_ALREADY_ASSIGNED)
 * and this device must connect as a secondary instead — or an admin transfers
 * the main here with their password.
 *
 * Offline-first: the claim needs the server only when choosing a location
 * (which happens right after an online login). Periodic checks never block a
 * main that simply can't reach the server.
 */
import { restRequest, SyncServerUnavailableError } from '../../../../platform/restClient.js'
import { ConfigService } from './config.service.js'

export const MAIN_CONFLICT_PREFIX = 'MAIN_ALREADY_ASSIGNED:'
export const MAIN_CLAIM_OFFLINE = 'MAIN_CLAIM_OFFLINE'

export const isMainRole = () => ConfigService.get('device_role') === 'main_server'

/** What the backend needs to know about this device. */
export function mainIdentity(self) {
  return {
    deviceIdentifier: self?.deviceIdentifier ?? self?.id,
    deviceId: self?.id,
    deviceName: self?.name,
    posType: self?.posType
  }
}

// A backend without /devices/main (not deployed yet): don't block the POS.
const unsupported = (err) =>
  err?.status === 404 && String(err?.data?.message ?? err?.message ?? '').startsWith('Route ')
const offline = (err) =>
  err instanceof SyncServerUnavailableError || err?.name === 'SyncServerUnavailableError'

const conflictError = (main) => new Error(MAIN_CONFLICT_PREFIX + JSON.stringify(main ?? {}))

function request(method, path, body) {
  return restRequest({ path, method, body, token: ConfigService.getAccessToken() })
}

export const MainDeviceService = {
  /**
   * Claim `locationId` for this device before it starts using it. Throws
   * `MAIN_ALREADY_ASSIGNED:{json}` if another device is main there, or
   * MAIN_CLAIM_OFFLINE if the server can't be reached (the claim can't be
   * verified, and a second local database must never start unverified).
   */
  async claim(identity, locationId) {
    try {
      return await request('POST', '/devices/main/claim', { ...identity, locationId })
    } catch (err) {
      if (err?.status === 409) throw conflictError(err.data?.main)
      if (unsupported(err)) return { isMain: true, unverified: true }
      if (offline(err)) throw new Error(MAIN_CLAIM_OFFLINE)
      throw err
    }
  },

  /**
   * Startup/periodic check for a main that already has a location:
   * - this device is main → ok
   * - nobody is main (e.g. installs from before this rule) → claim it
   * - another device is main (transferred away) → { ok: false, conflict }
   * - offline / old backend → ok (never block offline-first selling)
   */
  async check(identity, locationId) {
    if (!isMainRole() || !locationId || !ConfigService.getAccessToken()) {
      return { ok: true, skipped: true }
    }
    try {
      const query = new URLSearchParams({
        deviceIdentifier: identity.deviceIdentifier,
        locationId
      })
      const status = await request('GET', `/devices/main/status?${query}`)
      if (status?.isMain) return { ok: true }
      if (status?.main) return { ok: false, conflict: status.main, locationId }
      await this.claim(identity, locationId)
      return { ok: true, claimed: true }
    } catch (err) {
      if (String(err?.message).startsWith(MAIN_CONFLICT_PREFIX)) {
        return {
          ok: false,
          conflict: JSON.parse(err.message.slice(MAIN_CONFLICT_PREFIX.length)),
          locationId
        }
      }
      if (offline(err) || unsupported(err) || err?.message === MAIN_CLAIM_OFFLINE) {
        return { ok: true, unverified: true }
      }
      console.warn('Main device check failed:', err?.message)
      return { ok: true, unverified: true }
    }
  },

  /** Admin, password-confirmed: make this device the location's main. */
  async transfer(identity, locationId, password) {
    try {
      await request('POST', '/devices/main/transfer', { ...identity, locationId, password })
      return { ok: true }
    } catch (err) {
      if (offline(err)) return { ok: false, error: 'SERVER_UNAVAILABLE' }
      return { ok: false, error: err?.data?.message ?? err?.message ?? 'TRANSFER_FAILED' }
    }
  },

  /** Stop being main (logout / becoming a secondary). Best effort. */
  async release(identity) {
    if (!ConfigService.getAccessToken()) return { released: false }
    try {
      return await request('POST', '/devices/main/release', {
        deviceIdentifier: identity.deviceIdentifier
      })
    } catch {
      return { released: false }
    }
  }
}
