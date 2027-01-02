// COPY of mmPosApp/src/main/db/services/kitchen/tracking.js (npm run engine). Do not edit here.
import { notifyDisplayChange } from '../../../lib/displayChangeEmitter.js'
import { ConfigService } from '../config.service.js'

// ── Order tracking on the tills (Settings → Kitchens) ────────────────────────

const TRACKING_KEY = 'kitchen_order_tracking'
/** A kitchen screen asks for its board every 5 seconds: after this long without asking, it is closed. */
export const KITCHEN_SCREEN_WINDOW_MS = 20 * 1000
let screenSeenAt = null

export const trackingOn = () => ConfigService.get(TRACKING_KEY) === '1'

const screenInUse = () =>
  screenSeenAt !== null && Date.now() - screenSeenAt <= KITCHEN_SCREEN_WINDOW_MS

/** Whether the tills show how far the kitchen is with each order, and whether a kitchen screen is open now. */
export const orderTracking = () => ({ enabled: trackingOn(), screenInUse: screenInUse() })

/** Turns it on or off. It stays on while a kitchen screen is open: what it marks has to reach the tills. */
export function setOrderTracking(enabled) {
  if (!enabled && screenInUse()) throw new Error('KITCHEN_SCREEN_IN_USE')
  ConfigService.set(TRACKING_KEY, enabled ? '1' : '0')
  notifyDisplayChange({ kind: 'both' })
  return orderTracking()
}

/** A kitchen screen is open: using one turns the tracking on. */
export function noteKitchenScreen() {
  screenSeenAt = Date.now()
  if (!trackingOn()) setOrderTracking(true)
}

export function __forgetKitchenScreenForTest() {
  screenSeenAt = null
}
