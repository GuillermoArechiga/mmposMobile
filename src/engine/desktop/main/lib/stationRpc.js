// COPY of mmPosApp/src/main/lib/stationRpc.js (npm run engine). Do not edit here.
/**
 * Cashier station → main device calls over the LAN (POST {main}/rpc).
 * The main runs its own IPC handler for the channel and returns the result.
 */
import { ConfigService } from '../db/services/config.service.js'
import { relocateMain } from '../../../platform/desktopOnly.js'

const RPC_TIMEOUT_MS = 15000

export const MAIN_DEVICE_UNREACHABLE = 'MAIN_DEVICE_UNREACHABLE'

/**
 * JSON turns an `undefined` argument into `null`, which would defeat handler
 * defaults like `(_, filters = {})`. Record which top-level arguments were
 * undefined so the main can restore them.
 */
export function encodeArgs(args = []) {
  const undefinedIndexes = []
  args.forEach((arg, index) => {
    if (arg === undefined) undefinedIndexes.push(index)
  })
  return { args: args.map((arg) => (arg === undefined ? null : arg)), undefinedIndexes }
}

export function decodeArgs(args = [], undefinedIndexes = []) {
  const restored = Array.isArray(args) ? [...args] : []
  for (const index of Array.isArray(undefinedIndexes) ? undefinedIndexes : []) {
    if (Number.isInteger(index) && index >= 0 && index < restored.length) {
      restored[index] = undefined
    }
  }
  return restored
}

export async function invokeOnMain(channel, args = []) {
  const url = ConfigService.get('local_server_url')
  const token = ConfigService.get('local_server_token')
  if (!url || !token) throw new Error('Cashier station is not paired with a main device')

  let res
  try {
    res = await fetch(`${url}/rpc`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-local-token': token },
      body: JSON.stringify({ channel, ...encodeArgs(args) }),
      signal: AbortSignal.timeout(RPC_TIMEOUT_MS)
    })
  } catch {
    // It may have a new IP address: look for it meanwhile, so the next call works.
    relocateMain()
    throw new Error(MAIN_DEVICE_UNREACHABLE)
  }

  // Unlinked, or another main took its address: the connection check says which (mainLocator.whoAnswered).
  if (res.status === 401) {
    relocateMain()
    throw new Error(MAIN_DEVICE_UNREACHABLE)
  }

  let data
  try {
    data = await res.json()
  } catch {
    throw new Error(`Main device returned an invalid response (HTTP ${res.status})`)
  }

  if (!data?.ok) throw new Error(data?.error || `Main device request failed (HTTP ${res.status})`)
  return data.result
}
