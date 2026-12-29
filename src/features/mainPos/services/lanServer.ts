import type { EnginePlatform, LanConnection } from '../../../engine/engine.js'

type Events = {
  connected: (event: { id: number; localAddress: string }) => void
  received: (event: { id: number; base64: string }) => void
  closed: (event: { id: number }) => void
  failed: (event: { reason: string }) => void
}
export type LanServerNative = {
  start: (port: number) => void
  stop: () => void
  write: (id: number, bytes: Uint8Array) => void
  close: (id: number) => void
  qrCode: (text: string) => string | null
  addListener: <Name extends keyof Events>(name: Name, listener: Events[Name]) => { remove: () => void }
}

/** The native listener as the engine wants it: one object per connection. */
export function createListen(native: LanServerNative): EnginePlatform['listen'] {
  return ({ port, onConnection, onFailed }) => {
    const connections = new Map<number, LanConnection>()
    const subscriptions = [
      native.addListener('connected', ({ id, localAddress }) => {
        const connection: LanConnection = {
          localAddress,
          write: (bytes) => native.write(id, bytes),
          close: () => native.close(id),
          onData: () => {},
          onClose: () => {}
        }
        connections.set(id, connection)
        onConnection(connection)
      }),
      native.addListener('received', ({ id, base64 }) => connections.get(id)?.onData(Uint8Array.from(atob(base64), (character) => character.charCodeAt(0)))),
      native.addListener('closed', ({ id }) => {
        const connection = connections.get(id)
        connections.delete(id)
        connection?.onClose()
      }),
      native.addListener('failed', ({ reason }) => onFailed(reason))
    ]
    native.start(port)
    return () => {
      native.stop()
      subscriptions.forEach((subscription) => subscription.remove())
      const open = [...connections.values()]
      connections.clear()
      open.forEach((connection) => connection.onClose())
    }
  }
}
