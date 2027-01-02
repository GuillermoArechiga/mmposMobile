// COPY of mmPosApp/src/main/lib/localNetwork/push.js (npm run engine). Do not edit here.
import { WebSocketServer } from '../../../../platform/ws.js'
import { onDisplayChange } from '../displayChangeEmitter.js'
import { kitchenSockets, posSockets, customerSockets } from './sockets.js'
import { isValidToken } from './pairing.js'

const WS_PATH = '/ws'
const BROADCAST_DEBOUNCE_MS = 200

let wss = null
let unsubscribeDisplayChange = null
let broadcastTimer = null
let pendingBroadcastKinds = new Set()
// ── WebSocket push (kitchen/POS display live updates) ───────────────────────

function socketSetForKind(kind) {
  if (kind === 'kitchen') return [kitchenSockets]
  if (kind === 'pos') return [posSockets]
  if (kind === 'customer') return [customerSockets]
  return [kitchenSockets, posSockets, customerSockets]
}

function flushBroadcast() {
  broadcastTimer = null
  const kinds = pendingBroadcastKinds
  pendingBroadcastKinds = new Set()

  const payload = JSON.stringify({ type: 'refetch' })
  for (const kind of kinds) {
    for (const set of socketSetForKind(kind)) {
      for (const ws of set) {
        try {
          ws.send(payload)
        } catch (err) {
          console.warn('Display push send failed:', err.message)
        }
      }
    }
  }
}

function scheduleBroadcast(kind) {
  pendingBroadcastKinds.add(kind)
  if (broadcastTimer) return
  broadcastTimer = setTimeout(flushBroadcast, BROADCAST_DEBOUNCE_MS)
}

export function attachWebSocketServer(httpServer) {
  wss = new WebSocketServer({ noServer: true })

  httpServer.on('upgrade', (req, socket, head) => {
    const { pathname } = new URL(req.url, 'http://localhost')
    if (pathname !== WS_PATH) {
      socket.destroy()
      return
    }

    const token = req.headers['x-local-token']
    if (!isValidToken(token)) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n')
      socket.destroy()
      return
    }

    const requested = req.headers['x-display-type']
    const displayType = requested === 'pos' || requested === 'customer' ? requested : 'kitchen'

    wss.handleUpgrade(req, socket, head, (ws) => {
      const set =
        displayType === 'pos'
          ? posSockets
          : displayType === 'customer'
            ? customerSockets
            : kitchenSockets
      // Lets "unlink" drop this terminal's live connection right away.
      ws.terminalToken = token
      set.add(ws)
      ws.on('close', () => set.delete(ws))
      ws.on('error', () => set.delete(ws))
    })
  })

  unsubscribeDisplayChange = onDisplayChange(({ kind }) => scheduleBroadcast(kind))
}

export function detachWebSocketServer() {
  if (broadcastTimer) {
    clearTimeout(broadcastTimer)
    broadcastTimer = null
  }
  pendingBroadcastKinds = new Set()

  if (unsubscribeDisplayChange) {
    unsubscribeDisplayChange()
    unsubscribeDisplayChange = null
  }

  for (const set of [kitchenSockets, posSockets, customerSockets]) {
    for (const ws of set) {
      try {
        ws.terminate()
      } catch {
        // already closed
      }
    }
    set.clear()
  }

  if (wss) {
    try {
      wss.close()
    } catch {
      // already closed
    }
    wss = null
  }
}
