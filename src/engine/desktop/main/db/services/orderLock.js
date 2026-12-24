// COPY of mmPosApp/src/main/db/services/orderLock.js (npm run engine). Do not edit here.
// Serializes async mutations to the same order. Electron's ipcMain.handle
// can interleave two concurrent invocations of an async handler at their
// `await` boundaries — without this, two rapid cart actions on the same
// order (e.g. a double-tap on a quantity +/- button) can both read the same
// pre-write order_item quantity and compute conflicting inventory deltas
// from it. Queuing them here means the second call's read always happens
// after the first call's write has fully landed.
const tails = new Map()

export function withOrderLock(orderId, fn) {
  const tail = tails.get(orderId) ?? Promise.resolve()
  // Run fn once the previous queued call settles, whether it succeeded or
  // failed — fn takes no arguments, so being invoked as the rejection
  // handler with the previous error is harmless.
  const run = tail.then(fn, fn)
  const settled = run.then(
    () => {},
    () => {}
  )
  tails.set(orderId, settled)
  settled.then(() => {
    if (tails.get(orderId) === settled) tails.delete(orderId)
  })
  return run
}
