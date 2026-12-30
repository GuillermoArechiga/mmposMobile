import { createContext, useContext, type ReactNode } from 'react'
import { LogOut, type LucideIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { useAuthStore } from '@/features/auth/store/useAuthStore'
import { HomeButton } from '@/features/setup/components/HomeButton'
import { AppLanguageSwitcher } from './components/AppLanguageSwitcher'
import { menuFor, type MenuSection } from './domain/menu'

/** What the menu and the top bar of every page show: the admin console's, or the main POS's (features/mainPos). */
export type ShellFrame = {
  sections: readonly MenuSection[]
  /** Whose business, or which location, it is. */
  place: string
  /** In the top bar instead of the app's name. */
  barTitle?: string
  /** The page needs the whole width: the menu is a drawer on a big tablet too. */
  drawer?: boolean
  /** Who is using it, and how they leave. */
  person: { name: string; role: string }
  leave: { label: string; icon: LucideIcon; onPress: () => void }
  /** On the right of the top bar. */
  actions?: ReactNode
  /** Under the top bar of every page. */
  notice?: ReactNode
}

const Context = createContext<ShellFrame | null>(null)
export const ShellFrameProvider = Context.Provider

export function useShellFrame(): ShellFrame {
  const { t } = useTranslation('nav')
  const given = useContext(Context)
  const user = useAuthStore((s) => s.user)
  const logout = useAuthStore((s) => s.logout)
  if (given) return given
  return {
    sections: menuFor(user?.role),
    place: user?.business?.name ?? t('adminConsole'),
    person: { name: [user?.name, user?.lastName].filter(Boolean).join(' ') || user?.email || '', role: user?.role ?? '' },
    leave: { label: t('logout'), icon: LogOut, onPress: () => void logout() },
    actions: (
      <>
        <HomeButton compact />
        <AppLanguageSwitcher />
      </>
    )
  }
}
