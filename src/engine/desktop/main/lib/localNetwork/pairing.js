// COPY of mmPosApp/src/main/lib/localNetwork/pairing.js (npm run engine). Do not edit here.
import { ConfigService } from '../../db/services/config.service.js'
import { PAIRING_ROLES, ROLE_TERMINAL } from '../stationAccess/roles.js'
import { endStaffSessionsFor } from './staffSessions.js'
import { socketsForToken } from './sockets.js'

// ── Pairing PIN ─────────────────────────────────────────────────────────────

// `role` is the kind of PIN the admin generates: 'terminal' (a computer) or
// 'mobile' (a phone or tablet, which becomes the mode chosen in the app: mobile
// POS, kitchen or secondary display). The single-role kinds still work.
export function generatePairingPin(role = ROLE_TERMINAL) {
  const grantedRole = PAIRING_ROLES.includes(role) ? role : ROLE_TERMINAL
  const pin = String(Math.floor(100000 + Math.random() * 900000))
  const expiresAt = String(Date.now() + 5 * 60 * 1000)
  ConfigService.set('local_pairing_pin', pin)
  ConfigService.set('local_pairing_pin_expires_at', expiresAt)
  ConfigService.set('local_pairing_pin_role', grantedRole)
  return { pin, expiresAt: Number(expiresAt), role: grantedRole }
}

/** Withdraws the PIN waiting to be used (the admin cancelled linking): it no longer links anything. */
export function cancelPairingPin() {
  ConfigService.set('local_pairing_pin', '')
  ConfigService.set('local_pairing_pin_expires_at', '0')
  ConfigService.set('local_pairing_pin_role', '')
}

export function getLocalPairingPin() {
  const pin = ConfigService.get('local_pairing_pin')
  const expires = ConfigService.get('local_pairing_pin_expires_at')
  if (!pin || !expires || Date.now() > Number(expires)) return null
  const role = ConfigService.get('local_pairing_pin_role')
  return {
    pin,
    expiresAt: Number(expires),
    role: PAIRING_ROLES.includes(role) ? role : ROLE_TERMINAL
  }
}

// ── Auth ─────────────────────────────────────────────────────────────────────

export function readPairedTerminals() {
  try {
    const paired = JSON.parse(ConfigService.get('local_paired_terminals') || '[]')
    return Array.isArray(paired) ? paired : []
  } catch {
    return []
  }
}

export function writePairedTerminals(list) {
  ConfigService.set('local_paired_terminals', JSON.stringify(list))
}

// When each linked terminal last made an authenticated request (this run).
const terminalLastSeen = new Map() // token → ISO time

export function isValidToken(token) {
  if (!token) return false
  const valid = readPairedTerminals().some((t) => t.token === token)
  if (valid) terminalLastSeen.set(token, new Date().toISOString())
  return valid
}

/** A linked device counts as connected while it holds a live socket or talked to this main this recently. */
export const ONLINE_WINDOW_MS = 90 * 1000

function isTerminalOnline(token) {
  if (socketsForToken(token).length > 0) return true
  const seen = Date.parse(terminalLastSeen.get(token) ?? '')
  return Number.isFinite(seen) && Date.now() - seen <= ONLINE_WINDOW_MS
}

// ── Linked terminals (main device: Settings → Device) ───────────────────────

/** Terminals linked to this main over the LAN. Tokens never leave this module. */
export function listPairedTerminals() {
  return readPairedTerminals().map((t) => ({
    deviceId: t.deviceId,
    deviceName: t.deviceName || 'Terminal',
    role: t.role ?? ROLE_TERMINAL,
    pairedAt: t.pairedAt ?? null,
    lastSeenAt: terminalLastSeen.get(t.token) ?? null,
    connected: isTerminalOnline(t.token)
  }))
}

export const MAX_TERMINAL_NAME_LENGTH = 60

/**
 * Renames a linked terminal (the label the admin sees in the list). Returns
 * the cleaned name, or null if no such terminal. Throws NAME_REQUIRED /
 * NAME_TOO_LONG. The name is kept if the terminal links again.
 */
export function renamePairedTerminal(deviceId, name) {
  const clean = String(name ?? '')
    .replace(/\s+/g, ' ')
    .trim()
  if (!clean) throw new Error('NAME_REQUIRED')
  if (clean.length > MAX_TERMINAL_NAME_LENGTH) throw new Error('NAME_TOO_LONG')
  const list = readPairedTerminals()
  const target = list.find((t) => t.deviceId === deviceId)
  if (!target) return null
  target.deviceName = clean
  target.customName = true
  writePairedTerminals(list)
  return clean
}

/**
 * Unlinks a terminal: its token stops working immediately (every LAN request
 * and the live push), so it can't read or write through this main anymore.
 */
export function revokePairedTerminal(deviceId) {
  const list = readPairedTerminals()
  const removed = list.filter((t) => t.deviceId === deviceId)
  if (!removed.length) return false
  writePairedTerminals(list.filter((t) => t.deviceId !== deviceId))
  for (const { token } of removed) {
    terminalLastSeen.delete(token)
    endStaffSessionsFor(token)
    for (const ws of socketsForToken(token)) {
      try {
        ws.close(4001, 'UNPAIRED')
      } catch {
        /* already closed */
      }
    }
  }
  return true
}
