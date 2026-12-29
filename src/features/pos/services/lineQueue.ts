type AddLine = {
  /** The order on screen, or null to open one with this line. */
  orderId: string | null
  open: () => Promise<string | null>
  add: (orderId: string) => Promise<unknown>
}

/**
 * Adds lines one after another. Codes scanned faster than they are saved would otherwise each open an order of their
 * own, because the screen does not know yet about the first one's.
 */
export function createLineQueue() {
  let last: Promise<string | null> = Promise.resolve(null)
  let waiting = 0
  return ({ orderId, open, add }: AddLine): Promise<string | null> => {
    const behind = waiting > 0
    waiting++
    last = last
      .then(async (before) => {
        const id = orderId ?? (behind ? before : null) ?? (await open())
        if (id) await add(id)
        return id
      })
      .catch(() => null)
      .finally(() => waiting--)
    return last
  }
}
