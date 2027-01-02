// COPY of mmPosApp/src/main/db/services/sync/connectionError.js (npm run engine). Do not edit here.
export function isSyncServerUnavailable(err) {
  return (
    err?.code === 'SYNC_SERVER_UNAVAILABLE' ||
    String(err?.message ?? '').includes('Cannot reach sync server') ||
    String(err?.message ?? '').includes('fetch failed')
  )
}

/**
 * What a failed request means for whoever asked to sync: that the session ended, that the app is too old, or its own
 * message. Being offline is normal and is not logged.
 */
export function connectionError(err, what) {
  const message = err?.message ?? ''
  if (message === 'APP_UPDATE_REQUIRED') return new Error(message)
  if (message.includes('Unauthorized') || message.includes('jwt') || message.includes('401')) {
    return new Error('SESSION_EXPIRED')
  }
  if (!isSyncServerUnavailable(err)) console.error(`❌ ${what} failed:`, message)
  return new Error(message || `${what} failed`)
}
