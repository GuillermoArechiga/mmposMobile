// COPY of mmPosApp/src/main/db/services/config.service.js (npm run engine). Do not edit here.
import { db } from '../../../../platform/database.js'
// Derived from FLUSH_TABLES (see src/shared/syncTables.js) so a newly synced
// table is wiped on logout without having to remember this list too.
import { LOGOUT_FLUSH_TABLES } from '../../../shared/syncTables.js'

export const ConfigService = {
  get(key) {
    return db.get(`SELECT value FROM app_config WHERE key = ? LIMIT 1`, [key])?.value ?? null
  },

  set(key, value) {
    db.run(
      `
      INSERT INTO app_config (key, value, updatedAt)
      VALUES (?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET
        value = excluded.value,
        updatedAt = excluded.updatedAt
      `,
      [key, value, new Date().toISOString()]
    )

    return true
  },

  delete(key) {
    db.run(`DELETE FROM app_config WHERE key = ?`, [key])
    return true
  },

  clear() {
    db.run(`DELETE FROM app_config`)
    return true
  },

  getSetup() {
    return {
      deviceRole: this.get('device_role'),
      serverUrl: this.get('server_url')
    }
  },

  setSetup({ deviceRole, serverUrl }) {
    this.set('device_role', deviceRole)
    this.set('server_url', serverUrl)
    return true
  },

  /**
   * The cloud session (token, refresh token, user, subscription snapshot).
   *
   * This lives in SQLite rather than the renderer's localStorage because
   * localStorage is Chromium *profile* state: it is scoped to the renderer's
   * origin and is lost whenever that origin changes (a dev-server port shift),
   * the profile is cleared, or the LevelDB store is corrupted. An offline-first
   * POS cannot have its only proof of login sitting somewhere that fragile —
   * and the main process, which does the actual syncing, could not read it.
   */
  getSession() {
    const raw = this.get('session')
    if (!raw) return null

    try {
      return JSON.parse(raw)
    } catch {
      // A corrupt row is worse than none — drop it so the app falls back to
      // the login screen instead of throwing on every read.
      this.delete('session')
      return null
    }
  },

  setSession(session) {
    if (!session) return this.clearSession()

    this.set('session', JSON.stringify(session))
    // accessToken is mirrored to its own key because the main-process sync
    // path reads it directly (see sync.ipc.js#getAccessToken) and predates
    // the session row.
    if (session.token) this.setAccessToken(session.token)
    return true
  },

  clearSession() {
    this.delete('session')
    this.clearAccessToken()
    return true
  },

  getAccessToken() {
    return this.get('accessToken')
  },

  setAccessToken(token) {
    return this.set('accessToken', token)
  },

  clearAccessToken() {
    return this.delete('accessToken')
  },

  getDeviceToken() {
    return this.get('local_api_token')
  },

  setDeviceToken(token) {
    return this.set('local_api_token', token)
  },

  clearDeviceToken() {
    return this.delete('local_api_token')
  },

  flushOnLogout() {
    // The user table (and its PINs) is wiped below. Resetting admin PINs is
    // no longer a logout side effect: it is an explicit, password-confirmed
    // choice handled by the backend (auth:logoutDevice with resetAdminPins).
    db.exec('PRAGMA foreign_keys = OFF')
    try {
      for (const table of LOGOUT_FLUSH_TABLES) {
        db.run(`DELETE FROM "${table}"`)
      }
      db.run(`UPDATE device SET locationId = NULL, updatedAt = CURRENT_TIMESTAMP`)
    } finally {
      db.exec('PRAGMA foreign_keys = ON')
    }

    this.clearSession()
    return true
  }
}
