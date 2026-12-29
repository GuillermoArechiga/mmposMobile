import { unzlibSync } from 'fflate'

/** Channels of each PNG color type; the one with a palette is left out because phones never write it. */
const CHANNELS: Record<number, number> = { 0: 1, 2: 3, 4: 2, 6: 4 }
const FIRST_CHUNK = 8

/** Undoes the filter of one row: each byte was stored as its difference with its neighbors. */
function unfilter(filter: number, row: Uint8Array, above: Uint8Array, step: number) {
  for (let i = 0; i < row.length; i++) {
    const left = i >= step ? row[i - step] : 0
    const up = above[i]
    if (filter === 1) row[i] += left
    else if (filter === 2) row[i] += up
    else if (filter === 3) row[i] += (left + up) >> 1
    else if (filter === 4) {
      const corner = i >= step ? above[i - step] : 0
      const [byLeft, byUp, byCorner] = [Math.abs(up - corner), Math.abs(left - corner), Math.abs(left + up - 2 * corner)]
      row[i] += byLeft <= byUp && byLeft <= byCorner ? left : byUp <= byCorner ? up : corner
    }
  }
}

/** The RGBA pixels of a PNG written by the phone (8 or 16 bits, not interlaced). Throws on anything else. */
export function pngPixels(file: Uint8Array): { data: Uint8Array; width: number; height: number } {
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength)
  const header = FIRST_CHUNK + 8
  const width = view.getUint32(header)
  const height = view.getUint32(header + 4)
  const bytesPerSample = file[header + 8] / 8
  const channels = CHANNELS[file[header + 9]]
  if (!channels || (bytesPerSample !== 1 && bytesPerSample !== 2) || file[header + 12] !== 0) throw new Error('PNG_NOT_SUPPORTED')

  const parts: Uint8Array[] = []
  for (let at = FIRST_CHUNK; at < file.length; at += view.getUint32(at) + 12) {
    const type = String.fromCharCode(...file.subarray(at + 4, at + 8))
    if (type === 'IDAT') parts.push(file.subarray(at + 8, at + 8 + view.getUint32(at)))
  }
  const packed = new Uint8Array(parts.reduce((size, part) => size + part.length, 0))
  parts.reduce((at, part) => (packed.set(part, at), at + part.length), 0)

  const step = channels * bytesPerSample
  const rowBytes = width * step
  const raw = unzlibSync(packed, { out: new Uint8Array((rowBytes + 1) * height) })
  const data = new Uint8Array(width * height * 4)
  const colors = channels >= 3 ? 3 : 1
  const hasAlpha = channels === 2 || channels === 4
  let above: Uint8Array = new Uint8Array(rowBytes)
  for (let y = 0; y < height; y++) {
    const start = y * (rowBytes + 1)
    const row = raw.subarray(start + 1, start + 1 + rowBytes)
    unfilter(raw[start], row, above, step)
    above = row
    for (let x = 0; x < width; x++) {
      const from = x * step
      const to = (y * width + x) * 4
      for (let c = 0; c < 3; c++) data[to + c] = row[from + (colors === 3 ? c * bytesPerSample : 0)]
      data[to + 3] = hasAlpha ? row[from + colors * bytesPerSample] : 255
    }
  }
  return { data, width, height }
}
