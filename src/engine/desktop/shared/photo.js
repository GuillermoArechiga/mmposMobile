// COPY of mmPosApp/src/shared/photo.js (npm run engine). Do not edit here.
/** What a product photo is on every device (mmPosBackend/docs/product-photos-contract.md). No imports: any process can use it. */
export const PHOTO_MAX_BYTES = 5 * 1024 * 1024
export const PHOTO_SIZES = ['thumb', 'full']

const PHOTO_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

/** Also what makes an id safe to use in a file name. */
export const isPhotoId = (value) => typeof value === 'string' && PHOTO_ID.test(value)

/** The bytes a screen, a file or the network gave, as a Uint8Array, or null. */
export function toPhotoBytes(value) {
  if (ArrayBuffer.isView(value))
    return new Uint8Array(value.buffer, value.byteOffset, value.byteLength)
  // Not `instanceof`: an ArrayBuffer from another window or process has its own class.
  if (Object.prototype.toString.call(value) === '[object ArrayBuffer]') return new Uint8Array(value)
  return null
}

const startsWith = (bytes, signature, at = 0) =>
  signature.every((byte, i) => bytes[at + i] === byte)

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
const JPEG = [0xff, 0xd8, 0xff]
const RIFF = [0x52, 0x49, 0x46, 0x46]
const WEBP = [0x57, 0x45, 0x42, 0x50]

/** The kind of picture, by what the file says inside (its name and declared type can lie), or null. */
export function photoType(bytes) {
  if (!bytes || bytes.length < 16) return null
  if (startsWith(bytes, PNG)) return 'image/png'
  if (startsWith(bytes, JPEG)) return 'image/jpeg'
  if (startsWith(bytes, RIFF) && startsWith(bytes, WEBP, 8)) return 'image/webp'
  return null
}
