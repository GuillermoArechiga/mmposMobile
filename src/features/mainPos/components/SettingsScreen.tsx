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
  children: ReactNode
}

/** A page of Settings: the name and icon of its card, and back to where it was opened from. */
export function SettingsScreen({ screen, actions, onRefresh, children }: Props) {
  const { t } = useTranslation('mainAdmin')
  const staff = useStaffSession((s) => s.user)
  const words = screen === 'pins' ? 'staffPins' : SETTINGS_CARDS.find((card) => card.screen === screen)?.words
  const back = settingsHome(staff)
  return (
    <AppScreen
      icon={SETTINGS_ICONS[screen]}
      hue="orange"
      title={t(`settings.${words}`)}
      subtitle={t(`settings.${words}Desc`)}
      withLocation={false}
      backTo={back === `/main/${screen}` ? undefined : back}
      actions={actions}
      onRefresh={onRefresh}
    >
      {children}
    </AppScreen>
  )
}
