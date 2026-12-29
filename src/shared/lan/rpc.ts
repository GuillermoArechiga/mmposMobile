import { createRpcClient, type RpcClient } from './rpcClient.ts'
import { useLinkStore } from './linkStore.ts'
import { useStaffSession } from './staffSession.ts'

const remote = createRpcClient({
  getLink: () => useLinkStore.getState().getLink(),
  onUnreachable: () => void useLinkStore.getState().relocate(),
  onUnlinked: () => {
    useStaffSession.getState().end('main')
    useLinkStore.getState().markUnlinked()
  },
  getStaffSession: () => useStaffSession.getState().session,
  onStaffLocked: () => useStaffSession.getState().end('main')
})

let own: RpcClient | null = null

/** While this device is itself the main, its own database answers instead of another device (features/mainPos). */
export function answerHere(client: RpcClient | null) {
  own = client
}

/** This device is the main right now: what it shows never comes from another one. */
export const isAnsweredHere = (): boolean => own !== null

/** The app's one connection to the main device (see rpcClient.ts), whichever device that is. */
export const rpc: RpcClient = {
  call: (channel, args, options) => (own ?? remote).call(channel, args, options),
  get: (path, options) => (own ?? remote).get(path, options),
  post: (path, payload, options) => (own ?? remote).post(path, payload, options)
}
