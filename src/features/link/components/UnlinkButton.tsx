import { Unlink } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { useLinkStore } from '@/shared/lan/linkStore'
import { Button } from '@/shared/ui/Button'
import { confirmAction } from '@/shared/ui/confirm'
import { IconButton } from '@/shared/ui/IconButton'
import { posService } from '@/features/pos/services/posService'

/** Unlinks this device from its main (asks first). `onUnlink` closes what it is in. */
export function UnlinkButton({ compact = false, onUnlink }: { compact?: boolean; onUnlink?: () => void }) {
  const { t } = useTranslation('pos')
  const unlink = useLinkStore((s) => s.unlink)
  const ask = () =>
    confirmAction({
      title: t('gate.unlinkConfirmTitle'),
      body: t('gate.unlinkConfirmBody'),
      confirmLabel: t('gate.unlink'),
      cancelLabel: t('cancel.keep'),
      onConfirm: async () => {
        posService.lock('user')
        onUnlink?.()
        await unlink()
      }
    })
  if (compact) return <IconButton icon={Unlink} label={t('gate.unlink')} onPress={ask} />
  return <Button variant="dangerSoft" icon={Unlink} label={t('gate.unlink')} onPress={ask} />
}
