import { useState } from 'react'
import { useErrorText } from './useErrorText'

/** One write at a time (save, delete, send): whether it is working, and in words why the last one failed. */
export function useWork() {
  const errorText = useErrorText()
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  /** True when it worked. */
  const run = async (write: () => Promise<unknown>): Promise<boolean> => {
    setBusy(true)
    setFailure(null)
    try {
      await write()
      return true
    } catch (err) {
      setFailure(errorText(err))
      return false
    } finally {
      setBusy(false)
    }
  }
  return { busy, failure, run, clear: () => setFailure(null) }
}
