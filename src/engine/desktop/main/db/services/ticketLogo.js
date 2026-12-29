// COPY of mmPosApp/src/main/db/services/ticketLogo.js (npm run engine). Do not edit here.
import { Buffer } from '../../../../platform/buffer.js'
// The mmPOS signature printed at the bottom of customer tickets: the fork and
// spoon mark and the name "mmPOS" on ONE row, drawn as a single image
// (resources/ticket-brand.png) because a thermal printer can't put text beside
// a picture.
//
// Thermal printers can't print a PNG, so it is thresholded to black and white
// once and sent as an ESC/POS raster image (GS v 0). System printers get the
// same black-and-white image as a small PNG, so both tickets look identical.
// When the image can't be loaded (tests, no Electron), `getTicketLogo()`
// returns null and the tickets print the name as text instead.
import { nativeImage } from '../../../../platform/electron.js'

// Widest the signature may be, in printer dots: the 58 mm paper prints 384.
export const MAX_LOGO_DOTS = 360
// Pixels darker than this (after compositing on white) become ink.
const INK_BELOW = 150

let logoPath = null
let cached // undefined = not tried yet

export function setTicketLogoPath(path) {
  logoPath = path
  cached = undefined
}

/**
 * BGRA pixels → rows of 1-bit ink flags (true = print a dot). Transparent
 * pixels count as white paper.
 */
export function bitmapToInk(bgra, width, height, inkBelow = INK_BELOW) {
  const rows = []
  for (let y = 0; y < height; y++) {
    const row = new Array(width)
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      const alpha = bgra[i + 3] / 255
      const luminance = 0.114 * bgra[i] + 0.587 * bgra[i + 1] + 0.299 * bgra[i + 2]
      row[x] = alpha * luminance + (1 - alpha) * 255 < inkBelow
    }
    rows.push(row)
  }
  return rows
}

/** ESC/POS "GS v 0": print a raster image, 8 horizontal dots per byte (MSB first). */
export function inkToRasterCommand(rows) {
  const height = rows.length
  const width = rows[0]?.length ?? 0
  const bytesPerRow = Math.ceil(width / 8)
  const data = Buffer.alloc(bytesPerRow * height)
  rows.forEach((row, y) => {
    row.forEach((ink, x) => {
      if (ink) data[y * bytesPerRow + (x >> 3)] |= 0x80 >> (x & 7)
    })
  })
  return Buffer.concat([
    Buffer.from([
      0x1d,
      0x76,
      0x30,
      0x00,
      bytesPerRow & 0xff,
      bytesPerRow >> 8,
      height & 0xff,
      height >> 8
    ]),
    data
  ])
}

export function getTicketLogo() {
  if (cached !== undefined) return cached
  cached = null
  try {
    if (!logoPath || !nativeImage) return cached
    const source = nativeImage.createFromPath(logoPath)
    if (source.isEmpty()) return cached
    const natural = source.getSize()
    // Drawn at printer resolution already; only shrunk if it could overflow.
    const small =
      natural.width > MAX_LOGO_DOTS
        ? source.resize({ width: MAX_LOGO_DOTS, quality: 'best' })
        : source
    const { width, height } = small.getSize()
    const rows = bitmapToInk(small.toBitmap(), width, height)

    // The same mark as a black-and-white PNG for system printers.
    const bgra = Buffer.alloc(width * height * 4, 255)
    rows.forEach((row, y) =>
      row.forEach((ink, x) => {
        if (ink) bgra.fill(0, (y * width + x) * 4, (y * width + x) * 4 + 3)
      })
    )
    const dataUrl = nativeImage.createFromBitmap(bgra, { width, height }).toDataURL()

    cached = { width, height, raster: inkToRasterCommand(rows), dataUrl }
  } catch {
    cached = null
  }
  return cached
}
