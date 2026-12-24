// COPY of mmPosApp/src/main/lib/displayChangeEmitter.js (npm run engine). Do not edit here.
import { EventEmitter } from '../../../platform/events.js'

// Decouples order/shift mutations from the LAN WebSocket server — services
// call notifyDisplayChange() without knowing or caring whether anything is
// listening (no paired terminals, device not in main_server role, etc.).
const bus = new EventEmitter()

// Each listener is invoked in its own try/catch (not a single try/catch
// around emit()) so one bad listener can neither propagate back into a
// synchronous order mutation a cashier is waiting on, nor prevent any other
// subscribed listener from still running.
export function notifyDisplayChange(payload) {
  for (const listener of bus.listeners('change')) {
    try {
      listener(payload)
    } catch (err) {
      console.error('displayChangeEmitter listener failed:', err.message)
    }
  }
}

export function onDisplayChange(callback) {
  bus.on('change', callback)
  return () => bus.off('change', callback)
}
