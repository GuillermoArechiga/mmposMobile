// COPY of mmPosApp/src/main/db/services/print/escpos.js (npm run engine). Do not edit here.
import { Buffer } from '../../../../../platform/buffer.js'
import { printerCopies } from '../../../../shared/printerAddress.js'

// ─── ESC/POS constants ────────────────────────────────────────────────────────
export const ESC = 0x1b
export const GS = 0x1d

// Raw ESC/POS "GS ( k" QR command sequence — supported natively by the large
// majority of Epson-compatible thermal printers (the de facto POS standard),
// so the printer renders the QR itself; no image rendering needed here.
export function buildQrEscPos(data, { moduleSize = 6, errorCorrection = 'M' } = {}) {
  const bytes = Buffer.from(data, 'utf8')
  const storeLen = bytes.length + 3
  const pL = storeLen & 0xff
  const pH = (storeLen >> 8) & 0xff
  const ecLevel = { L: 0x30, M: 0x31, Q: 0x32, H: 0x33 }[errorCorrection] ?? 0x31

  return Buffer.concat([
    // Select model 2
    Buffer.from([GS, 0x28, 0x6b, 0x04, 0x00, 0x31, 0x41, 0x32, 0x00]),
    // Module size
    Buffer.from([GS, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x43, moduleSize]),
    // Error correction level
    Buffer.from([GS, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x45, ecLevel]),
    // Store data
    Buffer.from([GS, 0x28, 0x6b, pL, pH, 0x31, 0x50, 0x30]),
    bytes,
    // Print stored symbol
    Buffer.from([GS, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x51, 0x30])
  ])
}

// ─── Fallback design defaults (avoid circular dep with printer.service) ────────
/** A finished ticket, as many times as its printer is set to print each one. */
export const withCopies = (ticket, copies) =>
  Buffer.concat(Array.from({ length: printerCopies(copies) }, () => Buffer.from(ticket)))

/** One installed in the computer, which prints pages, and not one that takes the ticket's bytes. */
export const isSystemPrinter = (printer) =>
  printer?.connection === 'system' && Boolean(printer.systemName)
