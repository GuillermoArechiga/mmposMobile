import { normalizeMainUrl } from './mainUrl.ts'

/** What the main's pairing QR carries (mmPosApp localNetwork.ipc.js pairingQrPayload). */
export type PairingQr = { urls: string[]; pin: string }

/**
 * Reads a scanned pairing QR: `{"t":"mmpos-pair","v":1,"urls":[...],"pin":"123456"}`. Null for anything else (a
 * product barcode, another app's QR), so the scanner can say "that is not a mmPos code".
 */
export function parsePairingQr(text: string): PairingQr | null {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return null
  }
  if (!data || typeof data !== 'object') return null
  const { t, urls, pin } = data as { t?: unknown; urls?: unknown; pin?: unknown }
  if (t !== 'mmpos-pair' || typeof pin !== 'string' || !/^\d{6}$/.test(pin) || !Array.isArray(urls)) return null
  const clean = urls.map((u) => (typeof u === 'string' ? normalizeMainUrl(u) : null)).filter((u): u is string => Boolean(u))
  return clean.length > 0 ? { urls: [...new Set(clean)], pin } : null
}
