import { hex, sha256 } from './hash.js'
import { platform } from './platform.js'

const encoder = new TextEncoder()

export default {
  randomUUID: () => platform().randomUUID(),
  // The engine only ever asks for both as text in hex.
  randomBytes: (length) => {
    const bytes = platform().randomBytes(length)
    return { toString: () => hex(bytes) }
  },
  createHash(name) {
    if (name !== 'sha256') throw new Error(`No ${name} here`)
    let text = ''
    return {
      update(more) {
        text += more
        return this
      },
      digest: () => hex(sha256(encoder.encode(text)))
    }
  }
}
