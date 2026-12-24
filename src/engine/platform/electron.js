/** The desktop registers what its screens can ask for with `ipcMain.handle`; here the same screens call it directly. */
const handlers = new Map()

// The desktop prints through the system's printers and loads its logo with these; both know how to go without.
export const BrowserWindow = undefined
export const nativeImage = undefined

export const ipcMain = {
  handle: (channel, handler) => void handlers.set(channel, handler)
}

export function invoke(channel, args) {
  const handler = handlers.get(channel)
  if (!handler) throw new Error('CHANNEL_NOT_ALLOWED')
  return handler({}, ...args)
}
