import { useState, type ReactNode } from 'react'
import { House, MoreVertical, Unlink } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { BarButton } from '@/shared/ui/BarButton'
import { OptionGroup, OptionRow } from '@/shared/ui/OptionList'
import { SheetModal } from '@/shared/ui/SheetModal'
import { useGoHome } from '@/features/setup/hooks/useGoHome'
import { useAskUnlink } from '../hooks/useAskUnlink'
import { LinkedMain } from './LinkedMain'

/**
 * The "⋮" menu of a linked screen: which main it is linked to, the main menu (the link is kept; the main is told the
 * new use when it opens, see LinkGate) and unlinking. The main menu is here too because the customer's screen shows no
 * other button. `children` are the screen's own OptionRows, first (the display's "change screen").
 */
export function DeviceOptions({ children }: { children?: ReactNode }) {
  const { t } = useTranslation('pos')
  const [open, setOpen] = useState(false)
  const goHome = useGoHome()
  const close = () => setOpen(false)
  const askUnlink = useAskUnlink(close)
  return (
    <>
      <BarButton icon={MoreVertical} label={t('bar.options')} onPress={() => setOpen(true)} />
      <SheetModal visible={open} title={t('bar.options')} onClose={close}>
        <LinkedMain />
        <OptionGroup>
          {children}
          <OptionRow icon={House} title={t('nav:mainMenu')} hint={t('bar.mainMenuHint')} onPress={() => void goHome()} />
        </OptionGroup>
        <OptionGroup>
          <OptionRow danger asks icon={Unlink} title={t('gate.unlink')} hint={t('gate.unlinkHint')} onPress={askUnlink} />
        </OptionGroup>
      </SheetModal>
    </>
  )
}
