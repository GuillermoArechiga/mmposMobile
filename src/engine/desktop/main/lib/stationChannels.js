// COPY of mmPosApp/src/main/lib/stationChannels.js (npm run engine). Do not edit here.
/**
 * Cashier station routing table.
 *
 * A cashier station is a paired terminal (device_role = 'terminal') whose
 * display type is 'cashier': it runs the normal POS screens, but every read
 * and write goes to the MAIN device's database over the LAN (POST /rpc on the
 * main's local server). The station keeps no business data of its own.
 *
 * - REMOTE  → executed on the main device (also the main's /rpc allowlist).
 * - LOCAL   → always executed on the station itself (its own config, printers,
 *             pairing, app updates).
 * - anything else is refused on a station: the station is POS-only, so admin
 *   areas (inventory edits, users, settings, reports, cloud sync) stay on the
 *   main device.
 */
import { ConfigService } from '../db/services/config.service.js'
import { STATION_REMOTE_CHANNELS } from './stationAccess/till.js'
import {
  ROLE_MANAGER,
  ROLE_HANDHELD,
  ROLE_KITCHEN,
  ROLE_DISPLAY,
  ROLE_INVENTORY
} from './stationAccess/roles.js'
import { MANAGER_REMOTE_CHANNELS } from './stationAccess/manager.js'
import { HANDHELD_REMOTE_CHANNELS } from './stationAccess/handheld.js'
import { INVENTORY_REMOTE_CHANNELS } from './stationAccess/inventory.js'

// What each kind of linked device may do, and how its calls are checked.
export * from './stationAccess/roles.js'
export * from './stationAccess/till.js'
export * from './stationAccess/payload.js'
export * from './stationAccess/manager.js'
export * from './stationAccess/handheld.js'
export * from './stationAccess/inventory.js'

export const CASHIER_DISPLAY_TYPE = 'cashier'
export const DISPLAY_TYPE_CONFIG_KEY = 'secondary_display_type'

export function isCashierStation() {
  return (
    ConfigService.get('device_role') === 'terminal' &&
    ConfigService.get(DISPLAY_TYPE_CONFIG_KEY) === CASHIER_DISPLAY_TYPE
  )
}

/** Is `channel` callable over /rpc by a terminal paired with `role`? */
export function isRemoteChannelAllowed(role, channel) {
  if (role === ROLE_KITCHEN || role === ROLE_DISPLAY) return false
  if (role === ROLE_MANAGER) return MANAGER_REMOTE_CHANNELS.has(channel)
  if (role === ROLE_HANDHELD) return HANDHELD_REMOTE_CHANNELS.has(channel)
  if (role === ROLE_INVENTORY) return INVENTORY_REMOTE_CHANNELS.has(channel)
  return STATION_REMOTE_CHANNELS.has(channel)
}

const STATION_LOCAL_PREFIXES = [
  'localNet:',
  'printer:',
  'appUpdate:',
  'db:config:',
  'db:setup:',
  // The station's own second monitor (customer display)
  'customerDisplay:'
]

export function isStationRemoteChannel(channel) {
  return STATION_REMOTE_CHANNELS.has(channel)
}

/** 'remote' | 'local' | 'blocked' for a channel invoked on a cashier station. */
export function stationRouteFor(channel) {
  if (STATION_REMOTE_CHANNELS.has(channel)) return 'remote'
  if (STATION_LOCAL_PREFIXES.some((prefix) => channel.startsWith(prefix))) return 'local'
  return 'blocked'
}
