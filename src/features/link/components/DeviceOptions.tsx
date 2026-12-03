import { useState, type ReactNode } from 'react'
import { MoreVertical, Unlink } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { useLinkStore } from '@/shared/lan/linkStore'
import { Button } from '@/shared/ui/Button'
import { confirmAction } from '@/shared/ui/confirm'
import { IconButton } from '@/shared/ui/IconButton'
import { SheetModal } from '@/shared/ui/SheetModal'
import { useChangeMode } from '@/features/setup/hooks/useChangeMode'
import { LinkedMain } from './LinkedMain'

/**
 * The "⋮" menu of a LAN mode: change what this device is (the link is kept; the main is told the new mode when it
 * opens, see LinkGate), or unlink it from the main (asks first). The words live in the `pos` namespace (bar.options,
 * gate.*), shared by every LAN mode. `onBeforeLeave` lets a mode clean up first (the handheld ends its staff session);
 * `extra` adds the mode's own entries above the common ones (the display's "change screen").
 */
export function DeviceOptions({ onBeforeLeave, extra }: { onBeforeLeave?: () => void; extra?: (close: () => void) => ReactNode }) {
  const { t } = useTranslation('pos')
  const [open, setOpen] = useState(false)
  const unlink = useLinkStore((s) => s.unlink)
  const changeMode = useChangeMode()
  return (
    <>
      <IconButton icon={MoreVertical} label={t('bar.options')} onPress={() => setOpen(true)} />
      <SheetModal visible={open} title={t('bar.options')} onClose={() => setOpen(false)}>
        <LinkedMain />
        {extra?.(() => setOpen(false))}
        <Button
          variant="outline"
          label={t('gate.changeMode')}
          onPress={() => {
            onBeforeLeave?.()
            setOpen(false)
            void changeMode()
          }}
        />
        <Button
          variant="dangerSoft"
          icon={Unlink}
          label={t('gate.unlink')}
          onPress={() =>
            confirmAction({
              title: t('gate.unlinkConfirmTitle'),
              body: t('gate.unlinkConfirmBody'),
              confirmLabel: t('gate.unlink'),
              cancelLabel: t('cancel.keep'),
              onConfirm: async () => {
                onBeforeLeave?.()
                setOpen(false)
                await unlink()
              }
            })
          }
        />
      </SheetModal>
    </>
  )
}
