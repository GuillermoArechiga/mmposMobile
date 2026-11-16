type Listener = () => void
const listeners = new Set<Listener>()

/** "The server ended this session" (refresh refused): the auth store listens and signs out. */
export const sessionEvents = {
  onExpired(listener: Listener): () => void {
    listeners.add(listener)
    return () => listeners.delete(listener)
  },
  emitExpired(): void {
    for (const listener of listeners) listener()
  }
}
