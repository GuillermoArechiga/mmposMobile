/** The part of Node's Buffer that the ticket code uses, over plain Uint8Arrays. */
const encoder = new TextEncoder()
const decoder = new TextDecoder()

const wrap = (bytes) => Object.defineProperty(bytes, 'toString', { value: () => decoder.decode(bytes) })

export const Buffer = {
  from: (data) => wrap(typeof data === 'string' ? encoder.encode(data) : Uint8Array.from(data)),
  alloc: (size, fill = 0) => wrap(new Uint8Array(size).fill(fill)),
  concat(parts) {
    const all = new Uint8Array(parts.reduce((size, part) => size + part.length, 0))
    let at = 0
    for (const part of parts) {
      all.set(part, at)
      at += part.length
    }
    return wrap(all)
  }
}
