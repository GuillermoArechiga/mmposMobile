import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { serverText } from '@/i18n/serverText'
import { toAppError, userMessageKey } from '@/shared/api/errors'
import { Text } from '@/shared/ui/Text'
import { PinPad } from '@/features/pos/components/PinPad'

/** A new PIN, typed twice. `onSave` rejects when it cannot be used, and the person chooses another. */
export function NewPin({ onSave }: { onSave: (pin: string) => Promise<unknown> }) {
  const { t } = useTranslation('mainPos')
  const [first, setFirst] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  async function submit(pin: string) {
    setMessage(null)
    if (first === null) return setFirst(pin)
    setFirst(null)
    if (pin !== first) return setMessage(t('pins.mismatch'))
    setBusy(true)
    try {
      await onSave(pin)
    } catch (err) {
      const error = toAppError(err)
      setMessage(serverText(error.serverMessage) ?? t(userMessageKey(error)))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Text weight="semibold" style={{ textAlign: 'center' }}>
        {t(first === null ? 'pins.choose' : 'pins.repeat')}
      </Text>
      <PinPad busy={busy} message={message} onSubmit={submit} onClearMessage={() => setMessage(null)} />
    </>
  )
}
