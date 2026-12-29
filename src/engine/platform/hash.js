/**
 * SHA-1 (the WebSocket handshake) and SHA-256 (recognizing a linked device), at once: the system's own on a phone only
 * answers later, and the desktop's code does not wait.
 */
const rotl = (x, n) => (x << n) | (x >>> (32 - n))
const rotr = (x, n) => (x >>> n) | (x << (32 - n))

/** The message with its padding and length, as 32-bit words. */
function words(bytes) {
  const out = new Uint32Array((((bytes.length + 8) >> 6) + 1) * 16)
  bytes.forEach((byte, i) => (out[i >> 2] |= byte << (24 - (i % 4) * 8)))
  out[bytes.length >> 2] |= 0x80 << (24 - (bytes.length % 4) * 8)
  out[out.length - 1] = bytes.length * 8
  return out
}

const toBytes = (state) => Uint8Array.from([...state].flatMap((word) => [word >>> 24, (word >>> 16) & 255, (word >>> 8) & 255, word & 255]))

export function sha1(bytes) {
  const message = words(bytes)
  const h = new Uint32Array([0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476, 0xc3d2e1f0])
  const w = new Uint32Array(80)
  for (let block = 0; block < message.length; block += 16) {
    let [a, b, c, d, e] = h
    for (let i = 0; i < 80; i++) {
      w[i] = i < 16 ? message[block + i] : rotl(w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16], 1)
      const [f, k] =
        i < 20 ? [(b & c) | (~b & d), 0x5a827999] : i < 40 ? [b ^ c ^ d, 0x6ed9eba1] : i < 60 ? [(b & c) | (b & d) | (c & d), 0x8f1bbcdc] : [b ^ c ^ d, 0xca62c1d6]
      const next = (rotl(a, 5) + f + e + k + w[i]) | 0
      ;[a, b, c, d, e] = [next, a, rotl(b, 30), c, d]
    }
    ;[a, b, c, d, e].forEach((value, i) => (h[i] += value))
  }
  return toBytes(h)
}

// The first 32 bits of the fractional parts of the primes' square (H) and cube (K) roots, as the standard defines them.
const primes = []
for (let n = 2; primes.length < 64; n++) if (primes.every((p) => n % p)) primes.push(n)
const fraction = (x) => ((x - Math.floor(x)) * 2 ** 32) | 0
const H = primes.slice(0, 8).map((p) => fraction(Math.sqrt(p)))
const K = primes.map((p) => fraction(Math.cbrt(p)))

export function sha256(bytes) {
  const message = words(bytes)
  const h = new Uint32Array(H)
  const w = new Uint32Array(64)
  for (let block = 0; block < message.length; block += 16) {
    let [a, b, c, d, e, f, g, last] = h
    for (let i = 0; i < 64; i++) {
      if (i < 16) w[i] = message[block + i]
      else {
        const [x, y] = [w[i - 15], w[i - 2]]
        w[i] = w[i - 16] + (rotr(x, 7) ^ rotr(x, 18) ^ (x >>> 3)) + w[i - 7] + (rotr(y, 17) ^ rotr(y, 19) ^ (y >>> 10))
      }
      const t1 = (last + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0
      const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0
      ;[a, b, c, d, e, f, g, last] = [(t1 + t2) | 0, a, b, c, (d + t1) | 0, e, f, g]
    }
    ;[a, b, c, d, e, f, g, last].forEach((value, i) => (h[i] += value))
  }
  return toBytes(h)
}

export const hex = (bytes) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
