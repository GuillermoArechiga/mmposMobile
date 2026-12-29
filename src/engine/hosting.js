/**
 * Other devices linked to this main: the desktop's own server (localNetworkServer.js) on this device's
 * connections. Which device may ask for what, the PIN that links it and who is unlocked on it are decided there.
 */
import http from './platform/http.js'
import { ipcMain } from './platform/electron.js'
import { BusinessService } from './desktop/main/db/services/business.service.js'
import { registerFacturamaIPC } from './desktop/main/db/ipc/facturama.ipc.js'
import { registerLocationIPC } from './desktop/main/db/ipc/location.ipc.js'
import { registerStationIPC } from './desktop/main/db/ipc/station.ipc.js'
import { registerSubscriptionIPC } from './desktop/main/db/ipc/subscription.ipc.js'
import { DeviceService } from './desktop/main/db/services/device.service.js'
import { SubscriptionService } from './desktop/main/db/services/subscription.service.js'
import { setCustomerSnapshot } from './desktop/main/lib/customerSnapshot.js'
import { notifyDisplayChange } from './desktop/main/lib/displayChangeEmitter.js'
import { attachWebSocketServer, cancelPairingPin, detachWebSocketServer, getLocalPairingPin, handleRequest, listPairedTerminals, LOCAL_HTTP_PORT } from './desktop/main/lib/localNetworkServer.js'
import { buildCustomerSnapshot } from './desktop/renderer/src/app/customerDisplay/customerDisplaySnapshot.js'

/** Wrong linking PINs before the one on screen stops working: with six digits, guessing would otherwise be possible. */
export const MAX_WRONG_PAIRINGS = 10

const devices = new DeviceService()
const businesses = new BusinessService()
const subscriptions = new SubscriptionService()

// What only a linked computer asks for: phones have no use for these, and this device's screens have their own way.
registerFacturamaIPC()
registerLocationIPC()
registerStationIPC()
registerSubscriptionIPC()

ipcMain.handle('device:getSelf', () => devices.getSelf())
ipcMain.handle('db:device:get', () => devices.getSelf())
ipcMain.handle('station:getContext', async () => {
  const device = devices.getSelf()
  const business = device.businessId ? await businesses.getById(device.businessId).catch(() => null) : null
  // The desktop also says who signed in on it: here that account belongs to the app, not to the location's database.
  return { signedIn: true, user: null, business: business ?? null, subscription: subscriptions.computeStatus(device.businessId), device }
})

let server = null
let wrongPairings = 0

async function answer(req, res) {
  try {
    await handleRequest(req, res)
  } catch (err) {
    console.error('Local server request error:', err?.message)
    res.writeHead(500)
    res.end(JSON.stringify({ ok: false, error: 'INTERNAL_ERROR' }))
  }
  if (req.method !== 'POST' || !req.url.startsWith('/pair')) return
  if (res.statusCode !== 401) wrongPairings = 0
  else if (++wrongPairings >= MAX_WRONG_PAIRINGS) {
    wrongPairings = 0
    cancelPairingPin()
  }
}

/** Starts answering other devices. `onFailed(reason)`: it could not, or it stopped being able to. */
export function startHosting({ onFailed, port = LOCAL_HTTP_PORT } = {}) {
  if (server) return
  server = http.createServer((req, res) => void answer(req, res))
  server.on('error', (err) => {
    stopHosting()
    onFailed?.(err.message)
  })
  attachWebSocketServer(server)
  server.listen(port)
}

export function stopHosting() {
  if (!server) return
  detachWebSocketServer()
  server.close()
  server = null
}

export const linkedDevices = () => listPairedTerminals()
/** How long a linking PIN lasts (localNetworkServer.js generatePairingPin). */
export const PAIRING_PIN_MS = 5 * 60 * 1000
/** Is the PIN to link a device still waiting to be used? */
export const isPairingPinWaiting = () => getLocalPairingPin() !== null

/** What a phone or tablet used as the customer's screen shows now. */
export function showToCustomer(view) {
  setCustomerSnapshot(buildCustomerSnapshot(view))
  notifyDisplayChange({ kind: 'customer' })
}
