import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useStaffSession } from '@/shared/lan/staffSession'
import type { HeaderAction } from '@/shared/ui/PageHeader'
import { AppScreen } from '@/features/shell/components/AppScreen'
import { settingsHome, SETTINGS_CARDS } from '../domain/mainMenu'
import { SETTINGS_ICONS, type SettingsPageName } from './settingsIcons'

type Props = {
  screen: SettingsPageName
  actions?: readonly HeaderAction[]
  onRefresh?: () => unknown
  /** Of a page inside it (a form): its own name, and back to where it was opened from. */
  title?: string
  subtitle?: string
  backTo?: () => void
  children: ReactNode
}

/** A page of Settings: the name and icon of its card, and back to where it was opened from. */
export function SettingsScreen({ screen, actions, onRefresh, title, subtitle, backTo, children }: Props) {
  const { t } = useTranslation('mainAdmin')
  const staff = useStaffSession((s) => s.user)
  const words = screen === 'pins' ? 'staffPins' : SETTINGS_CARDS.find((card) => card.screen === screen)?.words
  const back = settingsHome(staff)
  return (
    <AppScreen
      icon={SETTINGS_ICONS[screen]}
      hue="orange"
      title={title ?? t(`settings.${words}`)}
      subtitle={subtitle ?? t(`settings.${words}Desc`)}
      backTo={backTo ?? (back === `/main/${screen}` ? undefined : back)}
      actions={actions}
      onRefresh={onRefresh}
    >
      {children}
    </AppScreen>
  )
}
