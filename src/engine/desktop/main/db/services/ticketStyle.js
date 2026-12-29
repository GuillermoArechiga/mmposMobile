// COPY of mmPosApp/src/main/db/services/ticketStyle.js (npm run engine). Do not edit here.
import { Buffer } from '../../../../platform/buffer.js'
// Print style for every ticket this device prints: line spacing, text size
// and (system printers only) font. Applied once, at the point the bytes/HTML
// leave for the printer, so each formatter stays unaware of it and the live
// preview runs through the very same transform.
//
// Thermal printers (raw ESC/POS) only have their built-in fonts, and the
// alternative one (Font B) is SMALLER — so "bigger" there means doubling the
// characters in BOTH directions (double width and height, so they keep their
// proportions) and re-flowing each line to the half of characters per line that
// then fit. Double height alone would stretch the letters.

export const TICKET_STYLE_KEY = 'ticket_style'

export const TICKET_STYLE_DEFAULTS = Object.freeze({
  spacing: 'normal', // normal | relaxed | loose
  size: 'normal', // normal | large
  font: 'sans' // mono | sans   (system printers)
})

const SPACINGS = ['normal', 'relaxed', 'loose']
const SIZES = ['normal', 'large']
const FONTS = ['mono', 'sans']

export function normalizeTicketStyle(style = {}) {
  const s = style ?? {}
  return {
    spacing: SPACINGS.includes(s.spacing) ? s.spacing : TICKET_STYLE_DEFAULTS.spacing,
    size: SIZES.includes(s.size) ? s.size : TICKET_STYLE_DEFAULTS.size,
    font: FONTS.includes(s.font) ? s.font : TICKET_STYLE_DEFAULTS.font
  }
}

const isDefault = (s) => s.spacing === 'normal' && s.size === 'normal'

// Line feed in printer dots (203 dpi; a normal character is 24 dots tall, a
// double-height one 48). Always above the character height so lines never
// touch. null = keep the printer's own default.
function lineDots(style) {
  const large = style.size === 'large'
  if (style.spacing === 'relaxed') return large ? 70 : 42
  if (style.spacing === 'loose') return large ? 82 : 54
  return large ? 58 : null
}

const ESC = 0x1b
const GS = 0x1d

// ── Large text ───────────────────────────────────────────────────────────────

// Double-size text holds half the characters per line, so every normal-size
// line is re-flowed to that: separators shrink, "label    value" rows keep the
// value on the right (wrapping the label if it no longer fits) and long text
// wraps at word boundaries.
function reflowLine(text, cap) {
  if (text.length <= cap) return [text]
  const trimmed = text.trim()
  if (trimmed.length && /^(.)\1*$/.test(trimmed) && /^[-=_*#.~]$/.test(trimmed[0])) {
    return [trimmed[0].repeat(cap)]
  }
  const indent = text.match(/^ */)[0]
  const body = text.slice(indent.length)
  const wrap = (str, room) => {
    const out = []
    let line = ''
    for (const word of str.split(' ').filter(Boolean)) {
      if (line && line.length + 1 + word.length <= room) line += ` ${word}`
      else {
        if (line) out.push(line)
        line = word
      }
      while (line.length > room) {
        out.push(line.slice(0, room))
        line = line.slice(room)
      }
    }
    if (line) out.push(line)
    return out.length ? out : ['']
  }

  const split = body.match(/^(.*?\S)\s{2,}(\S.*)$/)
  if (!split) return wrap(text.trim(), cap - indent.length).map((l) => indent + l)

  const [, left, right] = split
  if (indent.length + left.length + 1 + right.length <= cap) {
    return [indent + left + ' '.repeat(cap - indent.length - left.length - right.length) + right]
  }
  const labelLines = wrap(left, cap - indent.length).map((l) => indent + l)
  const last = labelLines[labelLines.length - 1]
  if (last.length + 1 + right.length <= cap) {
    labelLines[labelLines.length - 1] = last + ' '.repeat(cap - last.length - right.length) + right
    return labelLines
  }
  return [...labelLines, ...wrap(right, cap).map((l) => l.padStart(cap))]
}

// Large text is always at least double width AND double height, so letters
// keep their proportions (a wide-only or tall-only size gets the missing half).
const largeSize = (n) => ((n & 0xf0) === 0 ? n | 0x10 : n) | ((n & 0x0f) === 0 ? 0x01 : 0)

function applyLargeEscPos(bytes, dots, columns) {
  // 1 — split the stream into resets, size changes, raw blocks, text and line feeds.
  const els = []
  let size = 0
  let text = []
  const flushText = () => {
    if (text.length) els.push({ type: 'text', bytes: text, size })
    text = []
  }
  const raw = (from, to) => {
    flushText()
    els.push({ type: 'raw', bytes: [...bytes.subarray(from, Math.min(to, bytes.length))] })
  }
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i]
    if (b === ESC && bytes[i + 1] === 0x40) {
      flushText()
      size = 0
      els.push({ type: 'reset' })
      i += 1
    } else if (b === GS && bytes[i + 1] === 0x21) {
      flushText()
      size = bytes[i + 2]
      els.push({ type: 'size', n: size })
      i += 2
    } else if (b === GS && bytes[i + 1] === 0x76 && bytes[i + 2] === 0x30) {
      const len = 8 + (bytes[i + 4] + bytes[i + 5] * 256) * (bytes[i + 6] + bytes[i + 7] * 256)
      raw(i, i + len)
      i += len - 1
    } else if (b === GS && bytes[i + 1] === 0x28 && bytes[i + 2] === 0x6b) {
      const len = 5 + bytes[i + 3] + bytes[i + 4] * 256
      raw(i, i + len)
      i += len - 1
    } else if (b === GS && bytes[i + 1] === 0x56) {
      raw(i, bytes.length) // paper cut: nothing after it is content
      break
    } else if (b === ESC && bytes[i + 1] === 0x32) {
      raw(i, i + 2)
      i += 1
    } else if (b === ESC) {
      raw(i, i + 3) // ESC E / a / 3 / M / ! / t n
      i += 2
    } else if (b === 0x0a) {
      flushText()
      els.push({ type: 'lf' })
    } else {
      text.push(b)
    }
  }
  flushText()

  // 2 — characters per line: the widest line printed at normal width.
  const cols =
    columns ??
    els.reduce((max, el) => {
      if (el.type !== 'text' || (el.size & 0xf0) !== 0) return max
      return Math.max(max, Buffer.from(el.bytes).toString('utf8').length)
    }, 0)
  const cap = Math.max(Math.floor(cols / 2), 8)

  // 3 — write it back: each line is the elements before its line feed.
  const out = []
  const push = (arr) => {
    for (const x of arr) out.push(x)
  }
  const emitOther = (el) => {
    if (el.type === 'reset') {
      return [ESC, 0x40, ...(dots !== null ? [ESC, 0x33, dots] : []), GS, 0x21, 0x11]
    }
    if (el.type === 'size') return [GS, 0x21, largeSize(el.n)]
    return el.bytes
  }
  let line = []
  const endLine = () => {
    const texts = line.filter((el) => el.type === 'text')
    const reflowable = cols > 0 && texts.length === 1 && (texts[0].size & 0xf0) === 0
    for (const el of line) {
      if (el.type !== 'text') push(emitOther(el))
      else if (reflowable) {
        const lines = reflowLine(Buffer.from(el.bytes).toString('utf8'), cap)
        push(Buffer.from(lines.join('\n'), 'utf8'))
      } else push(el.bytes)
    }
    line = []
  }
  for (const el of els) {
    if (el.type === 'lf') {
      endLine()
      out.push(0x0a)
    } else line.push(el)
  }
  endLine()
  return Buffer.from(out)
}

/**
 * Rewrites an ESC/POS ticket for the style: after every reset (ESC @) it sets
 * the line spacing; large text doubles the characters in both directions and
 * re-flows the lines (see applyLargeEscPos). QR payloads and the logo are
 * copied untouched. `columns` is the ticket's characters per line when known;
 * otherwise it is read from the ticket's own widest line.
 */
export function applyEscPosStyle(buffer, rawStyle, { columns } = {}) {
  const style = normalizeTicketStyle(rawStyle)
  const bytes = Buffer.from(buffer ?? [])
  if (isDefault(style)) return bytes

  const dots = lineDots(style)
  if (style.size === 'large') return applyLargeEscPos(bytes, dots, columns)

  const out = []
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i]
    if (b === ESC && bytes[i + 1] === 0x40) {
      out.push(ESC, 0x40)
      if (dots !== null) out.push(ESC, 0x33, dots)
      i += 1
      continue
    }
    if (b === GS && bytes[i + 1] === 0x76 && bytes[i + 2] === 0x30) {
      // GS v 0 raster image: header + (bytes per row × rows) of picture data,
      // copied untouched.
      const size = (bytes[i + 4] + bytes[i + 5] * 256) * (bytes[i + 6] + bytes[i + 7] * 256)
      for (let j = i; j < i + 8 + size && j < bytes.length; j++) out.push(bytes[j])
      i += 7 + size
      continue
    }
    if (b === GS && bytes[i + 1] === 0x28 && bytes[i + 2] === 0x6b) {
      const len = bytes[i + 3] + bytes[i + 4] * 256
      for (let j = i; j < i + 5 + len && j < bytes.length; j++) out.push(bytes[j])
      i += 4 + len
      continue
    }
    out.push(b)
  }
  return Buffer.from(out)
}

const FONT_FAMILY = {
  mono: "'Courier New',Courier,monospace",
  sans: 'Arial,Helvetica,sans-serif'
}

/**
 * The same style for system printers (HTML tickets): every pt size in the
 * stylesheet grows for large text, line heights grow with the spacing, and
 * the font family is swapped. Paper width (mm) is never touched.
 */
export function applyHtmlStyle(html, rawStyle) {
  const style = normalizeTicketStyle(rawStyle)
  const sizeFactor = style.size === 'large' ? 1.2 : 1
  const spaceFactor = style.spacing === 'loose' ? 1.3 : style.spacing === 'relaxed' ? 1.15 : 1
  const round = (n) => Math.round(n * 100) / 100

  return String(html).replace(/<style>([\s\S]*?)<\/style>/, (_, css) => {
    let next = css
    if (sizeFactor !== 1) {
      next = next.replace(/(\d+(?:\.\d+)?)pt/g, (_m, n) => `${round(Number(n) * sizeFactor)}pt`)
    }
    if (spaceFactor !== 1) {
      next = next.replace(
        /line-height:(\d+(?:\.\d+)?)/g,
        (_m, n) => `line-height:${round(Number(n) * spaceFactor)}`
      )
    }
    next = next.replace(/font-family:[^;}]+/, `font-family:${FONT_FAMILY[style.font]}`)
    return `<style>${next}</style>`
  })
}
