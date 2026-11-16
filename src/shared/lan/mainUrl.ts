/** Port the main device's LAN server listens on (mmPosApp localNetworkServer.js). */
export const DEFAULT_MAIN_PORT = 45678

/**
 * What people type for the main device → an http URL:
 *   "192.168.0.232"            → http://192.168.0.232:45678
 *   "192.168.0.232:45678"      → http://192.168.0.232:45678
 *   "http://caja.local:45678/" → http://caja.local:45678
 * Returns null for anything that isn't a plausible LAN host.
 */
export function normalizeMainUrl(input: string): string | null {
  const text = String(input ?? '').trim()
  if (!text) return null
  const withScheme = /^https?:\/\//i.test(text) ? text : `http://${text}`
  let url: URL
  try {
    url = new URL(withScheme)
  } catch {
    return null
  }
  if (!/^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/i.test(url.hostname)) return null
  const port = url.port || String(DEFAULT_MAIN_PORT)
  if (!/^\d{2,5}$/.test(port) || Number(port) > 65535) return null
  return `${url.protocol}//${url.hostname}:${port}`
}

export const isValidPin = (pin: string): boolean => /^\d{6}$/.test(String(pin ?? '').trim())
