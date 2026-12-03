import { createRpcClient } from './rpcClient.ts'
import { useLinkStore } from './linkStore.ts'
import { useStaffSession } from './staffSession.ts'

/** The app's one connection to the main device (see rpcClient.ts). */
export const rpc = createRpcClient({
  getLink: () => useLinkStore.getState().getLink(),
  onUnreachable: () => void useLinkStore.getState().relocate(),
  onUnlinked: () => {
    useStaffSession.getState().end('main')
    useLinkStore.getState().markUnlinked()
  },
  getStaffSession: () => useStaffSession.getState().session,
  onStaffLocked: () => useStaffSession.getState().end('main')
})
