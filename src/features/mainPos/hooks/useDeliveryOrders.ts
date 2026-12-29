import { useCallback, useEffect, useRef, useState } from 'react'
import { Vibration } from 'react-native'
import { createAudioPlayer, setAudioModeAsync } from 'expo-audio'
import { isWaitingForAnswer, shouldRing } from '../domain/deliveryAlarm'
import type { DeliveryOrder } from '../schemas'
import { deliveryService } from '../services/deliveryService'
import { useMainDataStore } from '../store/useMainDataStore'

const RING_MS = 5000

/**
 * The open delivery orders of this main, read again after every sync (which is what brings them), with the alarm
 * while one waits for an answer and the numbers of those the platform canceled.
 */
export function useDeliveryOrders() {
  const sync = useMainDataStore((s) => s.sync)
  const [orders, setOrders] = useState<DeliveryOrder[]>([])
  const [canceled, setCanceled] = useState<string[]>([])
  const known = useRef<DeliveryOrder[]>([])

  const reload = useCallback(async () => {
    try {
      const open = await deliveryService.orders()
      const gone = known.current.filter((order) => !open.some((o) => o.id === order.id)).map((order) => order.id)
      known.current = open
      setOrders(open)
      if (gone.length) {
        const numbers = await deliveryService.canceled(gone)
        if (numbers.length) setCanceled((before) => [...before, ...numbers])
      }
    } catch (err) {
      // What is on screen stays; the next sync asks again.
      console.warn('Could not read the delivery orders:', err instanceof Error ? err.message : err)
    }
  }, [])

  useEffect(() => {
    const first = setTimeout(() => void reload(), 0)
    // The data is replaced after every sync pass: that is when new orders can be there.
    const stop = useMainDataStore.subscribe((state, before) => {
      if (state.data !== before.data) void reload()
    })
    return () => {
      clearTimeout(first)
      stop()
    }
  }, [reload])

  const waiting = orders.filter(isWaitingForAnswer).length
  useEffect(() => {
    if (!waiting) return
    // An order is worth hearing with the ringer switched off too.
    void setAudioModeAsync({ playsInSilentMode: true }).catch(() => {})
    const player = createAudioPlayer(require('../../../../assets/sounds/order.wav'))
    const ring = () => {
      if (!shouldRing(known.current)) return
      void player.seekTo(0).then(() => player.play())
      Vibration.vibrate()
    }
    ring()
    const timer = setInterval(ring, RING_MS)
    return () => {
      clearInterval(timer)
      player.remove()
    }
  }, [waiting])

  return {
    orders,
    waiting,
    canceled,
    dismissCanceled: () => setCanceled([]),
    reload,
    /** After an answer or a link: fetch what the server changed, then look again. */
    refresh: async () => {
      await sync()
      await reload()
    }
  }
}

export type DeliveryOrders = ReturnType<typeof useDeliveryOrders>
