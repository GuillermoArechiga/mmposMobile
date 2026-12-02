import { useCallback, useEffect, useState } from 'react'
import { toAppError, type AppError } from '../../../shared/api/errors.ts'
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

  useEffect(() => {
    if (!orderId) return undefined
    let active = true
    posService
      .getOrder(orderId)
      .then((o) => {
        if (active) setLoaded({ id: orderId, order: o ?? null })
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
      setLoaded({ id: next.id, order: next })
      return next
    } catch (err) {
      setError(toAppError(err))
      return null
    } finally {
      setBusy(false)
    }
  }, [])

  return { order, loading, busy, error, setError, run }
}
