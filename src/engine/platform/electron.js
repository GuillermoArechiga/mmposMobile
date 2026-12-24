/** The desktop registers what its screens can ask for with `ipcMain.handle`; here the same screens call it directly. */
const handlers = new Map()

// The desktop prints through the system's printers and loads its logo with these; both know how to go without.
export const BrowserWindow = undefined
export const nativeImage = undefined
export const dialog = undefined

export const ipcMain = {
  handle: (channel, handler) => void handlers.set(channel, handler)
}

/** `event` tells a handler that another device is asking (the desktop's ipcRouter.js). */
export function invoke(channel, args, event = {}) {
  const handler = handlers.get(channel)
  if (!handler) throw new Error('CHANNEL_NOT_ALLOWED')
  return handler(event, ...args)
}
