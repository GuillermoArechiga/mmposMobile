// COPY of mmPosApp/src/main/lib/localNetwork/pairRoutes.js (npm run engine). Do not edit here.
import crypto from '../../../../platform/crypto.js'
import { db } from '../../../../platform/database.js'
import { mainProof, tokenId } from '../lanIdentity.js'
import { canSwitchRole, resolvePairing } from '../stationAccess/roles.js'
import { Refused } from './http.js'
import {
  cancelPairingPin,
  getLocalPairingPin,
  isValidToken,
  readPairedTerminals,
  revokePairedTerminal,
  writePairedTerminals
} from './pairing.js'
import { lockStaffOf } from './staffSessions.js'
import { isMainSuperseded } from './superseded.js'

/** Bumped when the LAN contract gains something a client may depend on (2: handheld role + staff sessions). */
// 2: staff sessions for the handheld. 3: the kitchen role (read-only kitchen display on a phone or tablet).
// 4: the display role and /display/customer (a phone or tablet as the customer screen or POS summary).
// 6: a linked phone changes mode without linking again (`/role`). 7: the inventory role (quick inventory on a phone).
// 8: product photos (`/photos/:id/<thumb|full>.webp`, and `photoId` in the menu).
// 5: kitchen stations (`/display/kitchen?station=`, `/kitchen/stations`) and taking an order with a PIN (`/kitchen/assign`).
// 9: the kitchen moves an order along without a PIN (`/kitchen/progress`), or one of its products (`itemId`); READY, weights in the board and
//    `kitchen` in an order (how far the kitchen is with it).
export const LAN_API_VERSION = 9

// device_fallback_id is only ever set when machineIdSync() fails (see
// getDeviceIdentifier() in index.js) — on a normal machine it's never set,
// so read the device's real identifier straight from its own row instead.
function thisDevice() {
  const device = db.get(`SELECT deviceIdentifier, id, name, posType FROM device LIMIT 1`)
  return {
    deviceId: device?.deviceIdentifier ?? device?.id ?? 'unknown',
    deviceName: device?.name || 'Main POS',
    posType: device?.posType ?? null
  }
}

function health({ token }) {
  // A linked device checking on this main sends its token: that counts it as connected, even on a screen that asks
  // for nothing else (a phone choosing its mode, or locked).
  isValidToken(token)
  // posType lets a terminal offer the kitchen display only for restaurants.
  return { ok: true, ...thisDevice(), role: 'main_server', apiVersion: LAN_API_VERSION }
}

/** Checks the pairing PIN and gives the device the token it asks everything else with. */
async function pair({ readBody }) {
  if (isMainSuperseded()) throw new Refused(409, 'MAIN_SUPERSEDED')
  const body = (await readBody()) ?? {}
  const pinEntry = getLocalPairingPin()
  if (!pinEntry || body.pin !== pinEntry.pin) throw new Refused(401, 'INVALID_PIN')
  // The kind of PIN and what the device says it is decide its role (see resolvePairing). A refusal does not use
  // the PIN up.
  const granted = resolvePairing(pinEntry.role, { client: body.client, wants: body.wants })
  if (granted.error) throw new Refused(403, granted.error)
  cancelPairingPin()

  const token = crypto.randomBytes(32).toString('hex')
  const linked = readPairedTerminals()
  const previous = linked.find((t) => t.deviceId === body.deviceId)
  writePairedTerminals([
    ...linked.filter((t) => t.deviceId !== body.deviceId),
    {
      deviceId: body.deviceId,
      // A name the admin chose survives re-linking the same terminal.
      deviceName: previous?.customName ? previous.deviceName : body.deviceName || 'Terminal',
      ...(previous?.customName ? { customName: true } : {}),
      // What this pairing granted (a re-link takes the new role).
      role: granted.role,
      token,
      pairedAt: Date.now()
    }
  ])
  return { ok: true, token, serverDeviceId: thisDevice().deviceId }
}

/**
 * A linked device that lost this main (its IP changed) asks "is it you?" without sending its token (see
 * lanIdentity.js). The proof is bound to the address the question arrived on.
 */
async function locate({ req, readBody }) {
  const { id, nonce } = (await readBody()) ?? {}
  const entry = readPairedTerminals().find((t) => tokenId(t.token) === id)
  const address = req.socket?.localAddress?.replace(/^::ffff:/, '')
  if (!entry || !address || typeof nonce !== 'string' || !/^[a-f0-9]{32,64}$/.test(nonce))
    throw new Refused(404, 'NOT_FOUND')
  return { ok: true, proof: mainProof(entry.token, nonce, address) }
}

/** A linked terminal unlinks itself: its token is forgotten. */
function unpair({ terminal }) {
  revokePairedTerminal(terminal.deviceId)
  return { ok: true }
}

/** A linked phone was set to another mode: it gets that role, keeping its link. */
async function changeRole({ token, readBody }) {
  const { wants } = (await readBody()) ?? {}
  const list = readPairedTerminals()
  const entry = list.find((t) => t.token === token)
  if (!canSwitchRole(entry?.role, wants)) throw new Refused(403, 'ROLE_NOT_ALLOWED')
  if (entry.role !== wants) {
    entry.role = wants
    writePairedTerminals(list)
    // Whoever was unlocked on the old mode is not carried over; wrong-PIN counts are, so switching resets nothing.
    lockStaffOf(token)
  }
  return { ok: true, role: entry.role }
}

export const pairRoutes = [
  { method: 'GET', path: '/health', open: true, answer: health },
  { method: 'POST', path: '/pair', open: true, answer: pair },
  { method: 'POST', path: '/locate', open: true, answer: locate },
  { method: 'POST', path: '/unpair', answer: unpair },
  { method: 'POST', path: '/role', answer: changeRole }
]
