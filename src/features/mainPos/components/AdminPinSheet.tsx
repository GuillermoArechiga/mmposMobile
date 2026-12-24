import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { serverText } from '@/i18n/serverText'
import { toAppError, userMessageKey } from '@/shared/api/errors'
import { SheetModal } from '@/shared/ui/SheetModal'
import { Text } from '@/shared/ui/Text'
import { PinPad } from '@/features/pos/components/PinPad'
import { staffPinService } from '../services/staffPinService'

/** Asks for an administrator's PIN even when someone is unlocked: this device is in anybody's hands. */
export function AdminPinSheet({ visible, onClose, onAllowed }: { visible: boolean; onClose: () => void; onAllowed: () => void }) {
  const { t } = useTranslation('mainPos')
  return (
    <SheetModal visible={visible} title={t('pins.adminTitle')} onClose={onClose}>
      {visible ? <AskAdminPin onAllowed={onAllowed} /> : null}
    </SheetModal>
  )
}

function AskAdminPin({ onAllowed }: { onAllowed: () => void }) {
  const { t } = useTranslation('mainPos')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  async function submit(pin: string) {
    setBusy(true)
    setMessage(null)
    try {
      await staffPinService.checkAdminPin(pin)
      onAllowed()
    } catch (err) {
      const error = toAppError(err)
      setMessage(serverText(error.serverMessage) ?? t(userMessageKey(error)))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Text tone="secondary">{t('pins.adminBody')}</Text>
      <PinPad busy={busy} message={message} onSubmit={submit} onClearMessage={() => setMessage(null)} />
    </>
  )
}
