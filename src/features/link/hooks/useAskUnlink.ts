import { useTranslation } from 'react-i18next'
import { useLinkStore } from '@/shared/lan/linkStore'
import { confirmAction } from '@/shared/ui/confirm'
import { posService } from '@/features/pos/services/posService'

/** Unlinks this device from its main, asking first. `onUnlink` closes what the question was asked from. */
export function useAskUnlink(onUnlink?: () => void) {
  const { t } = useTranslation('pos')
  const unlink = useLinkStore((s) => s.unlink)
  return () =>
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
}
