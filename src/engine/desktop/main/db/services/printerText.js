// COPY of mmPosApp/src/main/db/services/printerText.js (npm run engine). Do not edit here.
/**
 * Tickets are written as UTF-8, which most thermal printers do not read: "Piña" comes out as two wrong characters.
 * This rewrites a finished ticket for code page 850 (Western Europe), which practically all of them have, one byte per
 * character, so columns stay aligned too. Commands, the QR code and pictures are copied untouched.
 */
const ESC = 0x1b
const GS = 0x1d
const CP850 =
  'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜø£Ø×ƒáíóúñÑªº¿®¬½¼¡«»░▒▓│┤ÁÂÀ©╣║╗╝¢¥┐└┴┬├─┼ãÃ╚╔╩╦╠═╬¤ðÐÊËÈıÍÎÏ┘┌█▄¦Ì▀ÓßÔÒõÕµþÞÚÛÙýÝ¯´\u00ad±‗¾¶§÷¸°¨·¹³²■\u00a0'
const CODES = new Map([...CP850].map((character, index) => [character, 0x80 + index]))
const REPLACED = {
  '€': 'EUR',
  '–': '-',
  '—': '-',
  '−': '-',
  '‘': "'",
  '’': "'",
  '“': '"',
  '”': '"',
  '…': '...',
  '•': '*'
}
const SPACES = /[\u00a0\u2000-\u200a\u202f\u205f]/g
// Out of the two-byte Chinese mode many printers start in, then code page 850.
const SELECT = [0x1c, 0x2e, ESC, 0x74, 0x02]

function encode(text) {
  const out = []
  for (const character of text.replace(SPACES, ' ').normalize('NFC')) {
    const code = character.codePointAt(0)
    if (code < 0x80) out.push(code)
    else if (CODES.has(character)) out.push(CODES.get(character))
    else if (REPLACED[character]) out.push(...encode(REPLACED[character]))
    else {
      const plain = character.normalize('NFD')[0]
      out.push(plain.charCodeAt(0) < 0x80 ? plain.charCodeAt(0) : 0x3f)
    }
  }
  return out
}

/** How long the command at `i` is. The ones that carry data say so in their header. */
function commandLength(bytes, i) {
  const [kind, name] = [bytes[i], bytes[i + 1]]
  if (kind === ESC) return name === 0x40 || name === 0x32 ? 2 : 3
  if (name === 0x76)
    return 8 + (bytes[i + 4] + bytes[i + 5] * 256) * (bytes[i + 6] + bytes[i + 7] * 256)
  if (name === 0x28) return 5 + bytes[i + 3] + bytes[i + 4] * 256
  return name === 0x56 ? 4 : 3
}

export function toPrinterText(bytes) {
  const decoder = new TextDecoder()
  const parts = []
  for (let i = 0; i < bytes.length; ) {
    if (bytes[i] === ESC || bytes[i] === GS) {
      const end = Math.min(i + commandLength(bytes, i), bytes.length)
      parts.push(bytes.subarray(i, end))
      if (bytes[i] === ESC && bytes[i + 1] === 0x40) parts.push(SELECT)
      i = end
      continue
    }
    const start = i
    while (i < bytes.length && bytes[i] !== ESC && bytes[i] !== GS) i++
    parts.push(encode(decoder.decode(bytes.subarray(start, i))))
  }
  const out = new Uint8Array(parts.reduce((size, part) => size + part.length, 0))
  let at = 0
  for (const part of parts) {
    out.set(part, at)
    at += part.length
  }
  return out
}
