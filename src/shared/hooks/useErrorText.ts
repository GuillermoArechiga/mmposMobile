import { useTranslation } from 'react-i18next'
import { serverText } from '@/i18n/serverText'
import { toAppError, userMessageKey } from '../api/errors'

type ErrorText = {
  (err: null | undefined): null
  (err: NonNullable<unknown>): string
  (err: unknown): string | null
}

/** What went wrong in the user's words: what the server said when it is known, or the app's own message. Null when nothing did. */
export function useErrorText(): ErrorText {
  const { t } = useTranslation('errors')
  return ((err: unknown) => {
    if (err === null || err === undefined) return null
    if (typeof err === 'string') return err
    const error = toAppError(err)
    return serverText(error.serverMessage) ?? t(userMessageKey(error))
  }) as ErrorText
}
