/**
 * The part of Node's `http` server that the desktop's local network server uses, over the connections the phone
 * accepts (platform().listen). Requests come from other mmPOS devices: small JSON, one at a time per connection. Answers are text, or bytes (a product's photo).
 */
import { platform } from './platform.js'

const MAX_HEAD = 16 * 1024
const MAX_BODY = 1024 * 1024
const REASONS = { 200: 'OK', 204: 'No Content', 400: 'Bad Request', 401: 'Unauthorized', 403: 'Forbidden', 404: 'Not Found', 409: 'Conflict', 423: 'Locked', 500: 'Internal Server Error' }

const encoder = new TextEncoder()
const decoder = new TextDecoder()

export function joined(a, b) {
  const out = new Uint8Array(a.length + b.length)
  out.set(a)
  out.set(b, a.length)
  return out
}

/** Where the blank line that ends the head starts, or -1. */
function headEnd(bytes) {
  for (let i = 0; i + 3 < bytes.length; i++) if (bytes[i] === 13 && bytes[i + 1] === 10 && bytes[i + 2] === 13 && bytes[i + 3] === 10) return i
  return -1
}

/** Method, address and headers (their names in lower case); null when it is not HTTP. */
function parseHead(text) {
  const [first, ...lines] = text.split('\r\n')
  const [method, url, version] = first.split(' ')
  if (!url?.startsWith('/') || !version?.startsWith('HTTP/1.')) return null
  const headers = {}
  for (const line of lines) {
    const colon = line.indexOf(':')
    if (colon < 1) return null
    headers[line.slice(0, colon).trim().toLowerCase()] = line.slice(colon + 1).trim()
  }
  return { method, url, headers }
}

/** The body is complete before anyone asks for it, so 'end' follows as soon as it is listened to. */
function request(head, body, localAddress) {
  const onData = []
  return {
    ...head,
    socket: { localAddress },
    on(event, listener) {
      if (event === 'data') onData.push(listener)
      if (event === 'end') {
        void Promise.resolve().then(() => {
          if (body.length) onData.forEach((give) => give(decoder.decode(body)))
          listener()
        })
      }
      return this
    }
  }
}

function response(connection, done) {
  const headers = {}
  return {
    statusCode: 200,
    setHeader(name, value) {
      headers[name] = value
    },
    writeHead(status) {
      this.statusCode = status
    },
    end(content = '') {
      const body = typeof content === 'string' ? encoder.encode(content) : content
      const lines = Object.entries({ ...headers, 'Content-Length': body.length }).map(([name, value]) => `${name}: ${value}\r\n`)
      connection.write(joined(encoder.encode(`HTTP/1.1 ${this.statusCode} ${REASONS[this.statusCode] ?? 'Status'}\r\n${lines.join('')}\r\n`), body))
      done()
    }
  }
}

class Server {
  #handler
  #listeners = new Map()
  #connections = new Set()
  #stop = null

  constructor(handler) {
    this.#handler = handler
  }

  on(event, listener) {
    this.#listeners.set(event, listener)
    return this
  }

  listen(port) {
    this.#stop = platform().listen({
      port,
      onConnection: (connection) => this.#accept(connection),
      onFailed: (reason) => this.#listeners.get('error')?.(new Error(reason))
    })
  }

  close() {
    this.#stop?.()
    this.#stop = null
    for (const connection of this.#connections) connection.close()
    this.#connections.clear()
  }

  #accept(connection) {
    let waiting = new Uint8Array(0)
    let busy = false
    this.#connections.add(connection)
    const refuse = () => {
      connection.write(encoder.encode('HTTP/1.1 400 Bad Request\r\nContent-Length: 0\r\nConnection: close\r\n\r\n'))
      connection.close()
    }

    const next = () => {
      if (busy) return
      const end = headEnd(waiting)
      if (end < 0) {
        if (waiting.length > MAX_HEAD) refuse()
        return
      }
      const head = parseHead(decoder.decode(waiting.subarray(0, end)))
      const length = Number(head?.headers['content-length'] ?? 0)
      // Nothing of ours sends a body in chunks.
      if (!head || !Number.isInteger(length) || length < 0 || length > MAX_BODY || head.headers['transfer-encoding']) return refuse()
      const start = end + 4
      if (waiting.length < start + length) return
      const body = waiting.slice(start, start + length)
      waiting = waiting.slice(start + length)

      if (head.headers.upgrade) return this.#upgrade(head, connection, waiting)
      busy = true
      const answer = response(connection, () => {
        busy = false
        next()
      })
      this.#handler(request(head, body, connection.localAddress), answer)
    }

    connection.onData = (bytes) => {
      waiting = joined(waiting, bytes)
      next()
    }
    connection.onClose = () => this.#connections.delete(connection)
  }

  #upgrade(head, connection, rest) {
    const socket = {
      write: (data) => connection.write(typeof data === 'string' ? encoder.encode(data) : data),
      destroy: () => connection.close(),
      /** From now on what arrives is no longer HTTP. */
      take: ({ onData, onClose }) => {
        const forget = connection.onClose
        connection.onData = onData
        connection.onClose = () => {
          forget()
          onClose()
        }
        if (rest.length) onData(rest)
      }
    }
    try {
      this.#listeners.get('upgrade')(request(head, new Uint8Array(0), connection.localAddress), socket, null)
    } catch {
      socket.destroy()
    }
  }
}

export default { createServer: (handler) => new Server(handler) }
