import { useRouter } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { ChevronLeft, Menu } from 'lucide-react-native'
import { useWindowClass } from '@/shared/layout/useWindowClass'
import { AppBar } from '@/shared/ui/AppBar'
import { BarButton } from '@/shared/ui/BarButton'
import { useMenuStore } from '../store/useMenuStore'
import { useShellFrame } from '../shellFrame'

/**
 * The app's bar on the console and the main POS: menu (or back) on the left, whose it is, and on the right of the same row the language flag, or
 * the buttons of the main POS. What needs attention goes right under it, on every page.
 */
export function TopBar({ backTo }: { /** A page, or how to leave what this one has open. */ backTo?: string | (() => void) }) {
  const { t } = useTranslation('nav')
  const router = useRouter()
  const setOpen = useMenuStore((s) => s.setOpen)
  const { sidebar } = useWindowClass()
  const { barTitle, place, actions, notice, drawer } = useShellFrame()
  const Icon = backTo ? ChevronLeft : Menu
  // With the permanent sidebar there is no menu to open (back arrows stay).
  const press = () => {
    if (typeof backTo === 'function') backTo()
    else if (backTo) router.navigate(backTo as never)
    else setOpen(true)
  }
  const showButton = Boolean(backTo) || !sidebar || drawer
  return (
    <>
      <AppBar leading={showButton ? <BarButton icon={Icon} label={backTo ? t('common:back') : t('menu')} onPress={press} /> : null} title={barTitle} subtitle={barTitle ? place : undefined} actions={actions} />
      {notice}
    </>
  )
}
