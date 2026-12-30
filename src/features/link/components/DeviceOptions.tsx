import { useState, type ReactNode } from 'react'
import { House, MoreVertical } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { Button } from '@/shared/ui/Button'
import { IconButton } from '@/shared/ui/IconButton'
import { SheetModal } from '@/shared/ui/SheetModal'
import { useGoHome } from '@/features/setup/hooks/useGoHome'
import { LinkedMain } from './LinkedMain'
import { UnlinkButton } from './UnlinkButton'

/**
 * The "⋮" menu of a linked screen: which main it is linked to, the main menu (the link is kept; the main is told the
 * new use when it opens, see LinkGate) and unlinking. The main menu is here too because the customer's screen shows no
 * other button. `extra` adds the screen's own entries above (the display's "change screen").
 */
export function DeviceOptions({ extra }: { extra?: (close: () => void) => ReactNode }) {
  const { t } = useTranslation('pos')
  const [open, setOpen] = useState(false)
  const goHome = useGoHome()
  const close = () => setOpen(false)
  return (
    <>
      <IconButton icon={MoreVertical} label={t('bar.options')} onPress={() => setOpen(true)} />
      <SheetModal visible={open} title={t('bar.options')} onClose={close}>
        <LinkedMain />
        {extra?.(close)}
        <Button
          variant="outline"
          icon={House}
          label={t('nav:mainMenu')}
          onPress={() => {
            close()
            void goHome()
          }}
        />
        <UnlinkButton onUnlink={close} />
      </SheetModal>
    </>
  )
}
