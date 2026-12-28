// COPY of mmPosApp/src/main/db/services/businessLogo.js (npm run engine). Do not edit here.
import { Buffer } from '../../../../platform/buffer.js'
// The business logo at the top of customer tickets. It is saved ready to
// print: a BMP of 1 bit per printer dot (1 = ink), so no image library is needed
// and every device prints the same (see shared/ticketLogoImage.js).
import { inkToRasterCommand } from './ticketLogo.js'

const PREFIX = 'data:image/bmp;base64,'
const MAX_WIDTH = 360 // dots; 58 mm paper prints 384
const MAX_HEIGHT = 200

/** { width, dataUrl, raster } or null when there is no logo, or not one we can print. */
export function getBusinessLogo(business) {
  const dataUrl = business?.ticketLogo
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith(PREFIX)) return null
  try {
    const bytes = Buffer.from(dataUrl.slice(PREFIX.length), 'base64')
    const start = bytes.readUInt32LE(10)
    const width = bytes.readInt32LE(18)
    const height = bytes.readInt32LE(22)
    const stride = Math.ceil(width / 32) * 4
    const printable = width > 0 && width <= MAX_WIDTH && height > 0 && height <= MAX_HEIGHT
    if (!printable || bytes.readUInt16LE(28) !== 1 || bytes.length < start + stride * height) {
      return null
    }

    const rows = Array.from({ length: height }, (_, y) => {
      const row = start + (height - 1 - y) * stride // the last row comes first
      return Array.from({ length: width }, (_, x) =>
        Boolean(bytes[row + (x >> 3)] & (0x80 >> (x & 7)))
      )
    })
    return { width, dataUrl, raster: inkToRasterCommand(rows) }
  } catch {
    return null
  }
}
