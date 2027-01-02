// COPY of mmPosApp/src/main/lib/localNetwork/staffSessions.js (npm run engine). Do not edit here.
import crypto from '../../../../platform/crypto.js'
import { invokeLocalHandler } from '../../../../platform/ipcRouter.js'
import {
  mayUnlockHandheld,
  handheldStaffView,
  isHandheldOpenChannel,
  prepareHandheldArgs
} from '../stationAccess/handheld.js'
import { ROLE_HANDHELD, ROLE_INVENTORY } from '../stationAccess/roles.js'
import {
  mayUnlockInventory,
  isInventoryOpenChannel,
  prepareInventoryArgs
} from '../stationAccess/inventory.js'

// ── Staff sessions on a phone ────────────────────────────────────────────────
// A handheld (mobile POS) or a quick-inventory phone unlocks with a staff PIN checked HERE; the session id
// it gets back (header x-staff-session) is bound to that phone's token, and
// every write it makes is attributed to that staff member on this main.

export const STAFF_SESSION_IDLE_MS = 15 * 60 * 1000
export const PIN_MAX_FAILURES = 5
export const PIN_LOCKOUT_MS = 60 * 1000

export const staffSessions = new Map() // sessionId → { token, user, lastActiveAt }
const pinFailures = new Map() // device token → { count, lockedUntil }

export function getStaffSession(token, sessionId) {
  const session = sessionId ? staffSessions.get(sessionId) : null
  if (!session || session.token !== token) return null
  if (Date.now() - session.lastActiveAt > STAFF_SESSION_IDLE_MS) {
    staffSessions.delete(sessionId)
    return null
  }
  session.lastActiveAt = Date.now()
  return session
}

export function lockStaffOf(token) {
  for (const [id, session] of staffSessions) if (session.token === token) staffSessions.delete(id)
}

export function endStaffSessionsFor(token) {
  lockStaffOf(token)
  pinFailures.delete(token)
}

function isPinLocked(token) {
  const lockedUntil = pinFailures.get(token)?.lockedUntil
  return Boolean(lockedUntil) && Date.now() < lockedUntil
}

/** Who may do what this device is asking and still has the PIN every administrator starts with. */
export async function defaultPinPeople({ role, mayUnlock }) {
  const event = { stationRequest: true, role }
  const people = await invokeLocalHandler('user:defaultPinPeople', [], event)
  return people.filter((person) => mayUnlock(person.role))
}

/**
 * Checks a staff PIN typed on a linked device: lockout after repeated failures, the PIN of someone active at this main's
 * location (the lock screen's check), and that their role may do what the device is asking. Returns `{ ok: true, user }`
 * or `{ ok: false, error }` (PIN_LOCKED, INVALID_PIN, ROLE_NOT_ALLOWED, or PIN_IS_DEFAULT when they must choose their
 * own first: see replaceDefaultPin).
 */
export async function checkStaffPin(token, pin, { role, mayUnlock }) {
  if (isPinLocked(token)) return { ok: false, error: 'PIN_LOCKED' }
  if (typeof pin !== 'string' || !/^\d{4,8}$/.test(pin)) return { ok: false, error: 'INVALID_PIN' }

  let user
  try {
    user = await invokeLocalHandler('user:validatePin', [{ pinHash: pin }], {
      stationRequest: true,
      role
    })
  } catch (err) {
    if (err?.message !== 'PIN_IS_DEFAULT') throw err
    const people = await defaultPinPeople({ role, mayUnlock })
    return { ok: false, error: people.length > 0 ? 'PIN_IS_DEFAULT' : 'ROLE_NOT_ALLOWED' }
  }
  if (!user) {
    const count = (pinFailures.get(token)?.count ?? 0) + 1
    pinFailures.set(
      token,
      count >= PIN_MAX_FAILURES
        ? { count: 0, lockedUntil: Date.now() + PIN_LOCKOUT_MS }
        : { count, lockedUntil: null }
    )
    return { ok: false, error: count >= PIN_MAX_FAILURES ? 'PIN_LOCKED' : 'INVALID_PIN' }
  }
  pinFailures.delete(token)
  if (!mayUnlock(user.role)) return { ok: false, error: 'ROLE_NOT_ALLOWED' }
  return { ok: true, user }
}

/** The phone modes a staff PIN unlocks: who may, what needs no PIN, and how a call is pinned to that person. */
export const STAFF_PIN_MODES = {
  [ROLE_HANDHELD]: {
    mayUnlock: mayUnlockHandheld,
    isOpenChannel: isHandheldOpenChannel,
    prepareArgs: prepareHandheldArgs
  },
  [ROLE_INVENTORY]: {
    mayUnlock: mayUnlockInventory,
    isOpenChannel: isInventoryOpenChannel,
    prepareArgs: prepareInventoryArgs
  }
}

/** PIN unlock on a phone. Returns `{ ok, result | error }` (errors: checkStaffPin's). */
export async function unlockStaff(token, pin, role) {
  const checked = await checkStaffPin(token, pin, {
    role,
    mayUnlock: STAFF_PIN_MODES[role].mayUnlock
  })
  if (!checked.ok) return checked

  const session = crypto.randomBytes(24).toString('hex')
  const view = handheldStaffView(checked.user)
  staffSessions.set(session, { token, user: view, lastActiveAt: Date.now() })
  return { ok: true, result: { session, user: view, idleMs: STAFF_SESSION_IDLE_MS } }
}

/** Someone with the default PIN says who they are and chooses their own, which unlocks the phone. Throws setPin's errors. */
export async function replaceDefaultPin(token, { userId, pin }, role) {
  if (isPinLocked(token)) return { ok: false, error: 'PIN_LOCKED' }
  const people = await defaultPinPeople({ role, mayUnlock: STAFF_PIN_MODES[role].mayUnlock })
  if (!people.some((person) => person.id === userId)) return { ok: false, error: 'INVALID_PIN' }
  await invokeLocalHandler('user:replaceDefaultPin', [{ userId, pin }], {
    stationRequest: true,
    role
  })
  return unlockStaff(token, pin, role)
}

export function __resetStaffSessionsForTest() {
  staffSessions.clear()
  pinFailures.clear()
}
