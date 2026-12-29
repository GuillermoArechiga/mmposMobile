import { useCallback, useEffect, useRef, useState } from 'react'
import { toAppError, type AppError } from '../../../shared/api/errors.ts'
import { isOpenOrder } from '../domain/orderRules.ts'
import { posService } from '../services/posService.ts'
import type { Order } from '../schemas.ts'

/**
 * One order being worked on (a table's ticket, or the current retail sale). Every write to the main answers the whole
 * order, which replaces what is shown: the screen never computes totals itself (tax rules live on the main).
 */
export function useOrder(orderId: string | null, liveTick: number) {
  // Keyed by id, so switching orders never flashes the previous one.
  const [loaded, setLoaded] = useState<{
    id: string
    order: Order | null
  } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<AppError | null>(null)
  const [closedElsewhere, setClosedElsewhere] = useState<string | null>(null)
  // The orders this screen already knows to be closed, because it closed them itself.
  const closedHereRef = useRef(new Set<string>())

  useEffect(() => {
    if (!orderId) return undefined
    let active = true
    posService
      .getOrder(orderId)
      .then((o) => {
        if (!active) return
        setLoaded({ id: orderId, order: o ?? null })
        if (o && !isOpenOrder(o) && !closedHereRef.current.has(orderId)) setClosedElsewhere(orderId)
      })
      .catch((err) => {
        if (active) setError(toAppError(err))
      })
    return () => {
      active = false
    }
    // liveTick: another device changed something, reload this order.
  }, [orderId, liveTick])

  const order = orderId && loaded?.id === orderId ? loaded.order : null
  const loading = Boolean(orderId) && loaded?.id !== orderId && !error

  /** Runs one write; its answer (the full order) becomes the order shown. Returns it, or null when it failed. */
  const run = useCallback(async (write: () => Promise<Order>): Promise<Order | null> => {
    setBusy(true)
    setError(null)
    try {
      const next = await write()
      if (!isOpenOrder(next)) closedHereRef.current.add(next.id)
      setLoaded({ id: next.id, order: next })
      return next
    } catch (err) {
      setError(toAppError(err))
      return null
    } finally {
      setBusy(false)
    }
  }, [])

  // Still being saved here: the answer of that write says how the order ended.
  const gone = Boolean(orderId) && closedElsewhere === orderId && !busy

  return { order, loading, busy, error, setError, run, closedElsewhere: gone }
}
