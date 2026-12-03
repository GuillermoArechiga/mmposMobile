/**
 * How long to ignore a repeat of the SAME code after one was accepted. The camera decodes every frame while a label
 * sits in view, so without this one scan would fire dozens of times a second until the phone moves away.
 */
export const DUPLICATE_SUPPRESS_MS = 2000

export type LastScan = { code: string | null; at: number }
export const NO_SCAN: LastScan = { code: null, at: 0 }

/** The code as stored: no surrounding whitespace or control characters (scanners sometimes append a newline). */
export const cleanCode = (raw: string): string => raw.replace(/[\u0000-\u001f\u007f]/g, '').trim()

/**
 * iOS reports a 12-digit UPC-A label as a 13-digit EAN-13 with a leading 0 (Android and the web scanner return the 12
 * digits). Products are saved with what the label prints, so give back the 12 digits.
 */
export function normalizeScan(type: string, data: string): string {
  const code = cleanCode(data)
  return type === 'ean13' && code.length === 13 && code.startsWith('0') ? code.slice(1) : code
}

/** Whether a decoded code should reach the app, and the state to remember. Empty codes and quick repeats are dropped. */
export function acceptScan(last: LastScan, raw: string, now: number): { accept: boolean; next: LastScan } {
  const code = cleanCode(raw)
  if (!code) return { accept: false, next: last }
  if (code === last.code && now - last.at < DUPLICATE_SUPPRESS_MS) return { accept: false, next: last }
  return { accept: true, next: { code, at: now } }
}
