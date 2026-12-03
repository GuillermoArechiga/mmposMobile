import { useEffect, useRef } from 'react'
import { useLinkStore } from './linkStore.ts'

const BACKOFF_MS = [2000, 5000, 10000, 20000]

/**
 * Live updates from the main (`ws://main/ws`): `onChange` runs whenever the main says what this screen shows changed
 * (x-display-type "pos": orders and the shift; "kitchen": the kitchen board; "customer": the customer screen), and once on every (re)connect so
 * nothing missed while offline stays stale. Reconnects with backoff; `onDown(true|false)` reports the connection state.
 */
export function useMainLive(onChange: () => void, onDown: (down: boolean) => void, enabled = true, displayType: 'pos' | 'kitchen' | 'customer' = 'pos') {
  const onChangeRef = useRef(onChange)
  const onDownRef = useRef(onDown)
  useEffect(() => {
    onChangeRef.current = onChange
    onDownRef.current = onDown
  })

  useEffect(() => {
    if (!enabled) return undefined
    let socket: WebSocket | null = null
    let timer: ReturnType<typeof setTimeout> | null = null
    let attempt = 0
    let stopped = false

    const connect = async () => {
      const link = await useLinkStore.getState().getLink()
      if (stopped || !link) return
      const url = link.url.replace(/^http/, 'ws') + '/ws'
      // React Native's WebSocket takes headers as a third argument (the browser's does not).
      const Ctor = WebSocket as unknown as new (url: string, protocols: string[] | null, options: { headers: Record<string, string> }) => WebSocket
      socket = new Ctor(url, null, { headers: { 'x-local-token': link.token, 'x-display-type': displayType } })
      socket.onopen = () => {
        attempt = 0
        onDownRef.current(false)
        onChangeRef.current()
      }
      socket.onmessage = (event) => {
        try {
          if (JSON.parse(String(event.data))?.type === 'refetch') onChangeRef.current()
        } catch {
          // not ours
        }
      }
      socket.onclose = () => {
        if (stopped) return
        onDownRef.current(true)
        timer = setTimeout(connect, BACKOFF_MS[Math.min(attempt++, BACKOFF_MS.length - 1)])
      }
      socket.onerror = () => socket?.close()
    }

    void connect()
    return () => {
      stopped = true
      if (timer) clearTimeout(timer)
      socket?.close()
    }
  }, [enabled, displayType])
}
