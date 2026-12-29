/** Types for ticketLogoImage.js, which is plain JavaScript shared with the desktop. */
export const LOGO_MAX_FILE_BYTES: number
export const LOGO_WORK_SIZE: number
/** `code` is a key of the business texts. */
export class LogoError extends Error {
  constructor(code: string)
  code: string
}
export type Pixels = { data: Uint8Array | Uint8ClampedArray; width: number; height: number }
/** RGBA pixels → the logo as a data URL. Throws a LogoError when they can't be one. */
export function logoFromPixels(pixels: Pixels): string
