import { useTranslation } from 'react-i18next'
import { Text } from '@/shared/ui/Text'
import { useWork } from '@/shared/hooks/useWork'
import { PinPad } from '@/features/pos/components/PinPad'
import { staffPinService } from '../services/staffPinService'

/** Asks for an administrator's PIN even when someone is unlocked: this device is in anybody's hands. */
export function AskAdminPin({ onAllowed }: { onAllowed: () => void }) {
  const { t } = useTranslation('mainPos')
  const { busy, failure: message, run, clear } = useWork()

  async function submit(pin: string) {
    await run(async () => {
      await staffPinService.checkAdminPin(pin)
      onAllowed()
    })
  }

  return (
    <>
      <Text tone="secondary">{t('pins.adminBody')}</Text>
      <PinPad busy={busy} message={message} onSubmit={submit} onClearMessage={() => clear()} />
    </>
  )
}
