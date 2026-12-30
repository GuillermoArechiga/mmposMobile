// COPY of mmPosApp/src/shared/printerAddress.js (npm run engine). Do not edit here.
/** Where practically every network ticket printer listens. */
export const PRINTER_PORT = 9100
export const PAPER_WIDTHS = [80, 58]
export const MAX_COPIES = 5

const HOST = /^(?!-)[a-z0-9-]+(\.[a-z0-9-]+)*$/i

/** "192.168.1.50", "192.168.1.50:9101" or a network name; null when it is none of them. */
export function parsePrinterAddress(text) {
  const [host, portText, ...rest] = String(text ?? '')
    .trim()
    .split(':')
  const port = portText === undefined ? PRINTER_PORT : Number(portText)
  if (rest.length || !HOST.test(host) || !Number.isInteger(port) || port < 1 || port > 65535) {
    return null
  }
  // Only digits and dots is meant as an IP address: it has to be a whole one.
  if (/^[\d.]+$/.test(host)) {
    const parts = host.split('.').map(Number)
    if (parts.length !== 4 || parts.some((part) => part > 255)) return null
    return { address: parts.join('.'), port }
  }
  return { address: host, port }
}

export const printerAddressText = ({ address, port }) =>
  !address ? '' : (port ?? PRINTER_PORT) === PRINTER_PORT ? address : `${address}:${port}`

/** How many times each ticket comes out: 1 to 5. */
export const printerCopies = (copies) =>
  Math.min(MAX_COPIES, Math.max(1, Math.trunc(Number(copies)) || 1))
