// COPY of mmPosApp/src/main/lib/localNetworkServer.js (npm run engine). Do not edit here.
import http from '../../../platform/http.js'
import { send } from './localNetwork/http.js'
import { attachWebSocketServer, detachWebSocketServer } from './localNetwork/push.js'
import { handleRequest } from './localNetwork/router.js'

// Everything the rest of the app uses of the local network, each part in its own file.
export { attachWebSocketServer, detachWebSocketServer, handleRequest }
export { LAN_API_VERSION } from './localNetwork/pairRoutes.js'
export {
  MAX_TERMINAL_NAME_LENGTH,
  ONLINE_WINDOW_MS,
  cancelPairingPin,
  generatePairingPin,
  getLocalPairingPin,
  listPairedTerminals,
  renamePairedTerminal,
  revokePairedTerminal
} from './localNetwork/pairing.js'
export {
  PIN_LOCKOUT_MS,
  PIN_MAX_FAILURES,
  STAFF_SESSION_IDLE_MS,
  __resetStaffSessionsForTest
} from './localNetwork/staffSessions.js'
export { isMainSuperseded, setMainSuperseded } from './localNetwork/superseded.js'

// The ports can be moved so the app tests (e2e/) never meet a real till on the same computer or network.
export const LOCAL_HTTP_PORT = Number(process.env.MMPOS_LAN_PORT) || 45678

let server = null

export function startLocalServer() {
  if (server) return

  server = http.createServer((req, res) => {
    handleRequest(req, res).catch((err) => {
      console.error('Local server request error:', err.message)
      try {
        send(res, 500, { ok: false, error: 'INTERNAL_ERROR' })
      } catch {
        // response may already be sent
      }
    })
  })

  attachWebSocketServer(server)

  server.listen(LOCAL_HTTP_PORT, '0.0.0.0', () => {
    console.log(`🌐 Local network server on :${LOCAL_HTTP_PORT}`)
  })

  server.on('error', (err) => {
    console.error('Local server error:', err.message)
  })
}

export function stopLocalServer() {
  detachWebSocketServer()

  if (server) {
    server.close()
    server = null
  }
}
