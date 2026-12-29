import { useEffect, useState } from 'react'
import { mainEngine } from '../services/mainEngine'

/** A device connects without anyone being told. */
const REFRESH_MS = 5000
const count = () => {
  const devices = mainEngine.hosting.devices()
  return {
    online: devices.filter((device) => device.connected).length,
    total: devices.length
  }
}

/** How many of the devices linked to this main are connected right now. */
export function useConnectedDevices() {
  const [seen, setSeen] = useState(count)
  useEffect(() => {
    const timer = setInterval(
      () =>
        setSeen((before) => {
          const now = count()
          return now.online === before.online && now.total === before.total ? before : now
        }),
      REFRESH_MS
    )
    return () => clearInterval(timer)
  }, [])
  return seen
}
