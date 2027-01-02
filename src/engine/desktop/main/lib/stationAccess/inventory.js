// COPY of mmPosApp/src/main/lib/stationAccess/inventory.js (npm run engine). Do not edit here.
import { roleMay } from '../../db/services/permission.service.js'
import { pick } from './payload.js'

// ── Quick inventory (a phone that adds stock and records counts) ─────────────
// The same staff PIN session as the handheld, for people who may change stock.

export const mayUnlockInventory = (role) =>
  ['receiveStock', 'adjustStock'].some((permission) => roleMay(role, permission))

export const INVENTORY_OPEN_CHANNELS = ['station:getContext', 'device:getSelf']

export const INVENTORY_STAFF_CHANNELS = [
  'item:searchMenu',
  'inventory:getStockForItem',
  'inventory:quickSave'
]

export const INVENTORY_REMOTE_CHANNELS = new Set([
  ...INVENTORY_OPEN_CHANNELS,
  ...INVENTORY_STAFF_CHANNELS
])

export const isInventoryOpenChannel = (channel) => INVENTORY_OPEN_CHANNELS.includes(channel)

/** Like prepareHandheldArgs: who and where are fixed here (a location the phone names is ignored). */
export function prepareInventoryArgs(channel, args = [], staff, { locationId = null } = {}) {
  const first = args[0]

  switch (channel) {
    case 'item:searchMenu':
      return [{ search: String(first?.search ?? ''), locationId, activeOnly: true, limit: 50 }]
    case 'inventory:getStockForItem':
      return [{ ...pick(first, ['itemId', 'variationId']), locationId }]
    case 'inventory:quickSave':
      return [
        {
          ...pick(first, ['itemId', 'variationId', 'mode', 'quantity', 'cost', 'reason']),
          locationId,
          userId: staff.id
        }
      ]
    default:
      return args
  }
}
