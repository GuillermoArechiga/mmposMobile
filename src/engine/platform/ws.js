/** The part of the `ws` package that the desktop's local network server uses: it only ever tells devices to ask again. */
import { sha1 } from './hash.js'
import { joined } from './http.js'

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11'
const TEXT = 1
const CLOSE = 8
const PING = 9
const PONG = 10
/** Devices send nothing but answers to our side of the protocol. */
const MAX_FRAME = 64 * 1024
const encoder = new TextEncoder()

/** One frame from the start of `bytes`; null while it is incomplete. Throws when it is not something we accept. */
export function readFrame(bytes) {
  if (bytes.length < 2) return null
  const masked = (bytes[1] & 0x80) !== 0
  let length = bytes[1] & 0x7f
  let at = 2
  if (length === 126) {
    if (bytes.length < 4) return null
    length = (bytes[2] << 8) | bytes[3]
    at = 4
  }
  if (!masked || length === 127 || length > MAX_FRAME) throw new Error('Unacceptable frame')
  const end = at + 4 + length
  if (bytes.length < end) return null
  const mask = bytes.subarray(at, at + 4)
  return { opcode: bytes[0] & 0x0f, payload: bytes.slice(at + 4, end).map((byte, i) => byte ^ mask[i % 4]), size: end }
}

function frame(opcode, payload) {
  const { length } = payload
  const head = length < 126 ? [0x80 | opcode, length] : [0x80 | opcode, 126, length >> 8, length & 255]
  return joined(Uint8Array.from(head), payload)
}

class WebSocket {
  #socket
  #listeners = { close: [], error: [] }
  #open = true
  #waiting = new Uint8Array(0)

  constructor(socket) {
    this.#socket = socket
    socket.take({ onData: (bytes) => this.#receive(bytes), onClose: () => this.#ended() })
  }

  on(event, listener) {
    this.#listeners[event]?.push(listener)
    return this
  }

  send(text) {
    if (this.#open) this.#socket.write(frame(TEXT, encoder.encode(text)))
  }

  close(code = 1000, reason = '') {
    if (!this.#open) return
    this.#socket.write(frame(CLOSE, joined(Uint8Array.from([code >> 8, code & 255]), encoder.encode(reason))))
    this.terminate()
  }

  terminate() {
    this.#socket.destroy()
    this.#ended()
  }

  #receive(bytes) {
    this.#waiting = joined(this.#waiting, bytes)
    try {
      for (let next = readFrame(this.#waiting); next && this.#open; next = readFrame(this.#waiting)) {
        this.#waiting = this.#waiting.slice(next.size)
        if (next.opcode === PING) this.#socket.write(frame(PONG, next.payload))
        if (next.opcode === CLOSE) this.close()
      }
    } catch {
      this.terminate()
    }
  }

  #ended() {
    if (!this.#open) return
    this.#open = false
    this.#listeners.close.forEach((listener) => listener())
  }
}

export class WebSocketServer {
  handleUpgrade(req, socket, _head, accepted) {
    const key = req.headers['sec-websocket-key']
    if (!key) return socket.destroy()
    const accept = btoa(String.fromCharCode(...sha1(encoder.encode(key + GUID))))
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`)
    accepted(new WebSocket(socket))
  }

  close() {}
}
