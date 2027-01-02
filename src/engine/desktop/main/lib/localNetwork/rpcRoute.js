// COPY of mmPosApp/src/main/lib/localNetwork/rpcRoute.js (npm run engine). Do not edit here.
import { db } from '../../../../platform/database.js'
import { ConfigService } from '../../db/services/config.service.js'
import { invokeLocalHandler } from '../../../../platform/ipcRouter.js'
import { ROLE_MANAGER } from '../stationAccess/roles.js'
import {
  assertManagerMayEditUser,
  isManagerWriteChannel,
  prepareManagerArgs
} from '../stationAccess/manager.js'
import { isRemoteChannelAllowed } from '../stationChannels.js'
import { stripSecrets } from '../stationAccess/payload.js'
import { decodeArgs } from '../stationRpc.js'
import { Refused } from './http.js'
import { getActiveLocationId } from './posState.js'
import {
  STAFF_PIN_MODES,
  defaultPinPeople,
  getStaffSession,
  replaceDefaultPin,
  staffSessions,
  unlockStaff
} from './staffSessions.js'
import { isMainSuperseded } from './superseded.js'

// Handler errors travel back as data so the station re-throws the same message the renderer would have seen locally.
const failed = (err) => ({ ok: false, error: err?.message || 'Request failed' })

/** The lock screen of a phone: unlock with a PIN checked here, lock to end it. None needs a session. */
const LOCK_SCREEN = {
  'staff:unlock': ({ token, role, input }) => unlockStaff(token, input?.pin, role),
  'staff:defaultPinPeople': async ({ role }) => ({
    ok: true,
    result: await defaultPinPeople({ role, mayUnlock: STAFF_PIN_MODES[role].mayUnlock })
  }),
  'staff:replaceDefaultPin': ({ token, role, input }) =>
    replaceDefaultPin(token, input ?? {}, role).catch(failed),
  'staff:lock': ({ token, sessionId }) => {
    if (getStaffSession(token, sessionId)) staffSessions.delete(sessionId)
    return { ok: true, result: { ok: true } }
  }
}

/** What a manager phone asks: it acts as the user signed in on this main, with credential fields fixed here. */
async function managerArgs(channel, args, terminal) {
  const actor = ConfigService.getSession()?.user ?? null
  const prepared = prepareManagerArgs(channel, args, actor)
  await assertManagerMayEditUser(channel, prepared, actor, (id) =>
    db.get(`SELECT id, role FROM "user" WHERE id = ? AND deletedAt IS NULL`, [id])
  )
  if (isManagerWriteChannel(channel)) {
    console.info(`[manager] ${terminal.customName || terminal.deviceName || 'phone'} → ${channel}`)
  }
  return prepared
}

/**
 * A linked device runs one allowlisted IPC channel against this device's database (see stationChannels.js and
 * ipcRouter.js). Its role, set by the PIN it paired with, decides which ones.
 */
async function rpc({ req, token, role, terminal, readBody }) {
  const { channel, args: sent, undefinedIndexes } = (await readBody()) ?? {}
  if (isMainSuperseded()) throw new Refused(409, 'MAIN_SUPERSEDED')

  const staffMode = STAFF_PIN_MODES[role]
  const sessionId = req.headers['x-staff-session']
  if (staffMode && Object.hasOwn(LOCK_SCREEN, channel ?? '')) {
    const input = Array.isArray(sent) ? sent[0] : null
    return LOCK_SCREEN[channel]({ token, role, input, sessionId })
  }
  if (!isRemoteChannelAllowed(role, channel)) throw new Refused(403, 'CHANNEL_NOT_ALLOWED')

  try {
    let args = decodeArgs(sent, undefinedIndexes)
    if (staffMode && !staffMode.isOpenChannel(channel)) {
      // Every call except the lock screen's needs an unlocked staff member.
      const staff = getStaffSession(token, sessionId)
      if (!staff) throw new Refused(423, 'STAFF_LOCKED')
      args = staffMode.prepareArgs(channel, args, staff.user, { locationId: getActiveLocationId() })
    }
    if (role === ROLE_MANAGER) args = await managerArgs(channel, args, terminal)

    const result = await invokeLocalHandler(channel, args, { stationRequest: true, role })
    return { ok: true, result: role === ROLE_MANAGER || staffMode ? stripSecrets(result) : result }
  } catch (err) {
    if (err instanceof Refused) throw err
    return failed(err)
  }
}

export const rpcRoute = { method: 'POST', path: '/rpc', answer: rpc }
