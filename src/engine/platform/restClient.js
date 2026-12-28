import { platform } from './platform.js'

export const SYNC_SERVER_UNAVAILABLE = 'SYNC_SERVER_UNAVAILABLE'

export class SyncServerUnavailableError extends Error {
  constructor(detail) {
    super(`Cannot reach sync server: ${detail || 'network request failed'}`)
    this.name = 'SyncServerUnavailableError'
    this.code = SYNC_SERVER_UNAVAILABLE
  }
}

/** The app's signed-in connection; it renews its own session, so a token passed in is ignored. */
export const restRequest = (input) => platform().restRequest(input)

// Only the desktop shows webhook addresses, where connections are set up.
export const getBackendUrl = () => ''
