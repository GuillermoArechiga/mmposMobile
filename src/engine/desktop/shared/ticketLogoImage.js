// COPY of mmPosApp/src/shared/ticketLogoImage.js (npm run engine). Do not edit here.
/**
 * Turns the pixels of any picture into the logo printed on tickets: black and white, at the resolution of a ticket
 * printer (8 dots per mm), as a BMP of 1 bit per dot. Every till and phone prints it as it is.
 *
 * mmPosWeb has a copy (src/app/business/ticketLogoImage.js) and mmposMobile gets one with `npm run engine`: the same
 * picture gives the same logo everywhere. Opening the file is up to each app.
 */
const MAX_WIDTH = 320 // 40 mm, fits 58 mm paper
const MAX_HEIGHT = 160 // 20 mm
const MIN_SIDE = 16 // 2 mm: anything thinner is a line, not a logo
const MAX_GROWTH = 2 // a small picture may double before it looks blurry
const HEADER_BYTES = 62

const NEARLY_WHITE = 245
const DARK = 60
const DARK_BACKGROUND_SHARE = 0.95

/** Limits for the chosen file, and the size worth reading its pixels at. */
export const LOGO_MAX_FILE_BYTES = 20 * 1024 * 1024
export const LOGO_MAX_PIXELS = 60_000_000
export const LOGO_WORK_SIZE = 1000

/** Why a picture can't be the logo; `code` is a key of the business texts. */
export class LogoError extends Error {
  constructor(code) {
    super(code)
    this.code = code
  }
}

const lightness = (data, i) => 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]

/** A white logo without a background: on white paper nothing would be seen. */
function isLightOnTransparent(data) {
  let transparent = 0
  let visible = 0
  let light = 0
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) {
      transparent++
      continue
    }
    visible++
    if (lightness(data, i) >= 200) light++
  }
  return transparent > 0 && visible > 0 && light / visible > 0.9
}

/** How light each pixel is (0–255) with the picture laid on paper of that lightness. */
function toLight(data, paper) {
  const light = new Float32Array(data.length / 4)
  for (let i = 0; i < light.length; i++) {
    const alpha = data[i * 4 + 3] / 255
    light[i] = lightness(data, i * 4) * alpha + paper * (1 - alpha)
  }
  return light
}

/** A logo on a black background would print as a solid block of ink. */
function hasDarkBackground(light, width, height) {
  let dark = 0
  const look = (x, y) => {
    if (light[y * width + x] < DARK) dark++
  }
  for (let x = 0; x < width; x++) [0, height - 1].forEach((y) => look(x, y))
  for (let y = 0; y < height; y++) [0, width - 1].forEach((x) => look(x, y))
  return dark / (2 * (width + height)) >= DARK_BACKGROUND_SHARE
}

/** The part that isn't white margin, or null when everything is white. */
function findContent(light, width, height) {
  let [left, top, right, bottom] = [width, height, -1, -1]
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (light[y * width + x] >= NEARLY_WHITE) continue
      if (x < left) left = x
      if (x > right) right = x
      if (y < top) top = y
      if (y > bottom) bottom = y
    }
  }
  return right < 0 ? null : { x: left, y: top, width: right - left + 1, height: bottom - top + 1 }
}

/** For each of `count` new pixels, which old ones it covers and how much each one counts. */
function shares(count, start, size) {
  const scale = size / count
  const reach = Math.max(1, scale)
  return Array.from({ length: count }, (_, i) => {
    const center = start + (i + 0.5) * scale
    const first = Math.max(start, Math.floor(center - reach))
    const last = Math.min(start + size, Math.ceil(center + reach))
    const weights = []
    for (let n = first; n < last; n++) {
      weights.push(Math.max(0, 1 - Math.abs(n + 0.5 - center) / reach))
    }
    const total = weights.reduce((sum, weight) => sum + weight, 0)
    return { first, weights: weights.map((weight) => weight / total) }
  })
}

/** The `part` of a picture at another size, smooth both ways. */
function resize(light, width, part, newWidth, newHeight) {
  const columns = shares(newWidth, part.x, part.width)
  const rows = shares(newHeight, 0, part.height)
  const narrow = new Float32Array(newWidth * part.height)
  for (let y = 0; y < part.height; y++) {
    const row = (part.y + y) * width
    columns.forEach(({ first, weights }, x) => {
      let sum = 0
      for (let n = 0; n < weights.length; n++) sum += light[row + first + n] * weights[n]
      narrow[y * newWidth + x] = sum
    })
  }
  const result = new Float32Array(newWidth * newHeight)
  rows.forEach(({ first, weights }, y) => {
    for (let x = 0; x < newWidth; x++) {
      let sum = 0
      for (let n = 0; n < weights.length; n++)
        sum += narrow[(first + n) * newWidth + x] * weights[n]
      result[y * newWidth + x] = sum
    }
  })
  return result
}

/** Pale colors would print as a few loose dots: the darkest tone becomes black. */
function strengthen(light) {
  const sorted = Float32Array.from(light).sort()
  const darkest = sorted[Math.floor(sorted.length * 0.01)]
  if (darkest >= NEARLY_WHITE) return light
  return light.map((value) => Math.max(0, ((value - darkest) * 255) / (255 - darkest)))
}

/** Greys become a pattern of dots (Floyd–Steinberg). Returns rows of 1 = ink. */
function toDots(light, width, height) {
  const rows = []
  for (let y = 0; y < height; y++) {
    const row = new Uint8Array(width)
    for (let x = 0; x < width; x++) {
      const i = y * width + x
      row[x] = light[i] < 128 ? 1 : 0
      const error = light[i] - (row[x] ? 0 : 255)
      if (x + 1 < width) light[i + 1] += (error * 7) / 16
      if (y + 1 === height) continue
      if (x > 0) light[i + width - 1] += (error * 3) / 16
      light[i + width] += (error * 5) / 16
      if (x + 1 < width) light[i + width + 1] += error / 16
    }
    rows.push(row)
  }
  return rows
}

function toBmp(rows) {
  const height = rows.length
  const width = rows[0].length
  const stride = Math.ceil(width / 32) * 4
  const bytes = new Uint8Array(HEADER_BYTES + stride * height)
  const view = new DataView(bytes.buffer)
  bytes.set([0x42, 0x4d]) // "BM"
  view.setUint32(2, bytes.length, true)
  view.setUint32(10, HEADER_BYTES, true)
  view.setUint32(14, 40, true)
  view.setInt32(18, width, true)
  view.setInt32(22, height, true)
  view.setUint16(26, 1, true)
  view.setUint16(28, 1, true) // 1 bit per dot: 0 = white, 1 = black
  view.setUint32(34, stride * height, true)
  view.setUint32(46, 2, true)
  view.setUint32(54, 0x00ffffff, true)
  rows.forEach((row, y) => {
    const start = HEADER_BYTES + (height - 1 - y) * stride // the last row goes first
    row.forEach((ink, x) => {
      if (ink) bytes[start + (x >> 3)] |= 0x80 >> (x & 7)
    })
  })
  return bytes
}

/** RGBA pixels → the ticket logo as a data URL. Throws a LogoError when they can't be one. */
export function logoFromPixels({ data, width, height }) {
  // On white paper, or as a negative when only that way it can be seen.
  const lightLogo = isLightOnTransparent(data)
  const light = toLight(data, lightLogo ? 0 : 255)
  const invert = (values) => values.map((value) => 255 - value)
  // A picture that is dark all over has nothing to show as a negative: it stays as it is.
  const inverted =
    (lightLogo || hasDarkBackground(light, width, height)) &&
    findContent(invert(light), width, height)
  const content = inverted || (lightLogo ? null : findContent(light, width, height))
  if (!content) throw new LogoError('logoEmpty')

  const fit = Math.min(MAX_GROWTH, MAX_WIDTH / content.width, MAX_HEIGHT / content.height)
  const [w, h] = [content.width, content.height].map((side) => Math.max(1, Math.round(side * fit)))
  if (Math.min(w, h) < MIN_SIDE) throw new LogoError('logoTooThin')

  const resized = resize(light, width, content, w, h)
  const bytes = toBmp(toDots(strengthen(inverted ? invert(resized) : resized), w, h))
  return `data:image/bmp;base64,${btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(''))}`
}
