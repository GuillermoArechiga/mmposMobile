// COPY of mmPosApp/src/main/db/services/ticketRule.js (npm run engine). Do not edit here.
import { Buffer } from '../../../../platform/buffer.js'
// The lines across a thermal (ESC/POS) ticket, drawn as pictures.

// Dots across the printable area, and blank rows around a line.
const PAPER_DOTS = { 58: 384, 80: 576 }
const MARGIN = 8

/** Only a line spans the whole paper; the logo is narrower (see MAX_LOGO_DOTS). */
export const isRule = (bytesPerRow) => Object.values(PAPER_DOTS).includes(bytesPerRow * 8)

/** A solid line as wide as the paper (ESC/POS "GS v 0"). */
export function ruleRaster(paperWidth, thickness = 2) {
  const bytesPerRow = PAPER_DOTS[paperWidth === 58 ? 58 : 80] / 8
  const rows = thickness + MARGIN * 2
  const data = Buffer.alloc(bytesPerRow * rows)
  data.fill(0xff, bytesPerRow * MARGIN, bytesPerRow * (MARGIN + thickness))
  return Buffer.concat([Buffer.from([0x1d, 0x76, 0x30, 0, bytesPerRow, 0, rows, 0]), data])
}
