import { createRpcClient } from './rpcClient.ts'
import { useLinkStore } from './linkStore.ts'

/** The app's one connection to the main device (see rpcClient.ts). */
export const rpc = createRpcClient({
  getLink: () => useLinkStore.getState().getLink(),
  onUnlinked: () => useLinkStore.getState().markUnlinked()
})
