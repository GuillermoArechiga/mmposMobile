import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { serverText } from '@/i18n/serverText'
import { toAppError, userMessageKey } from '@/shared/api/errors'

/** What went wrong, in the words of the engine or of the app. */
export function useErrorText() {
  const { t } = useTranslation('mainPos')
  return (err: unknown): string => {
    const error = toAppError(err)
    return serverText(error.serverMessage) ?? t(userMessageKey(error))
  }
}

/** One write at a time of a settings page: whether it is working, and why the last one failed. */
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
