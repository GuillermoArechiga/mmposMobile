// COPY of mmPosApp/src/main/db/services/escposPreview.js (npm run engine). Do not edit here.
import { Buffer } from '../../../../platform/buffer.js'
// Turns the ESC/POS bytes the printer receives into styled text lines, so the
// ticket designer can show exactly what will be printed (same formatter, same
// spacing) instead of a hand-drawn mock.
//
// Handles the commands print.service.js emits: ESC @ (reset), ESC a (align),
// ESC E (bold), ESC ! (print mode), ESC 3 / ESC 2 (line spacing in dots — a
// normal character is 24 dots tall), ESC M (font), GS ! (character size),
// GS v 0 (picture: the logo or a line across the paper), GS V (cut — ends the ticket), GS ( k (QR code — a placeholder line) and LF.

import { isRule } from './ticketRule.js'

const ESC = 0x1b
const GS = 0x1d
const LF = 0x0a
const ALIGN = ['left', 'center', 'right']

const isBlank = (line) => !line.text.trim() && !line.logo && !line.ruleDots

export function decodeEscPos(buffer) {
  const bytes = buffer instanceof Uint8Array ? buffer : Buffer.from(buffer ?? [])
  const lines = []
  let style = { align: 'left', bold: false, tall: false, wide: false, lineDots: null }
  let current = []
  let lineStyle = null
  let qrPending = false

  const flush = () => {
    const text = Buffer.from(current).toString('utf8')
    lines.push({ text, ...(lineStyle ?? style) })
    current = []
    lineStyle = null
  }

  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i]
    if (b === ESC) {
      const cmd = bytes[i + 1]
      if (cmd === 0x40) {
        style = { align: 'left', bold: false, tall: false, wide: false, lineDots: null }
        i += 1
      } else if (cmd === 0x33) {
        style = { ...style, lineDots: bytes[i + 2] }
        i += 2
      } else if (cmd === 0x32) {
        style = { ...style, lineDots: null }
        i += 1
      } else if (cmd === 0x4d) {
        i += 2
      } else if (cmd === 0x61) {
        style = { ...style, align: ALIGN[bytes[i + 2] % 48] ?? 'left' }
        i += 2
      } else if (cmd === 0x45) {
        style = { ...style, bold: bytes[i + 2] === 1 }
        i += 2
      } else if (cmd === 0x21) {
        const n = bytes[i + 2]
        style = {
          ...style,
          bold: Boolean(n & 0x08),
          tall: Boolean(n & 0x10),
          wide: Boolean(n & 0x20)
        }
        i += 2
      } else {
        i += 1
      }
      continue
    }
    if (b === GS) {
      const cmd = bytes[i + 1]
      if (cmd === 0x21) {
        const n = bytes[i + 2]
        style = { ...style, wide: (n & 0xf0) > 0, tall: (n & 0x0f) > 0 }
        i += 2
      } else if (cmd === 0x56) {
        break // paper cut: the ticket ends here
      } else if (cmd === 0x76 && bytes[i + 2] === 0x30) {
        // GS v 0 m xL xH yL yH data — a raster image (the logo)
        // or a line across the paper
        const bytesPerRow = bytes[i + 4] + bytes[i + 5] * 256
        const rows = bytes[i + 6] + bytes[i + 7] * 256
        i += 7 + bytesPerRow * rows
        if (current.length) flush()
        lines.push({
          text: '',
          ...style,
          ...(isRule(bytesPerRow) ? { ruleDots: rows } : { logo: true })
        })
      } else if (cmd === 0x28 && bytes[i + 2] === 0x6b) {
        // GS ( k pL pH data — skip the payload; mark the QR once
        const len = bytes[i + 3] + bytes[i + 4] * 256
        i += 4 + len
        if (!qrPending) {
          qrPending = true
          if (current.length) flush()
          lines.push({ text: '[QR]', ...style, qr: true })
        }
      } else {
        i += 1
      }
      continue
    }
    if (b === LF) {
      flush()
      continue
    }
    if (b < 0x20) continue
    if (current.length === 0) lineStyle = { ...style }
    current.push(b)
  }
  if (current.length) flush()

  // The feed lines before the cut are paper, not content.
  while (lines.length && isBlank(lines[lines.length - 1])) lines.pop()
  return lines
}
