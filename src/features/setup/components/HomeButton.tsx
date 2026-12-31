import { House } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { BarButton } from '@/shared/ui/BarButton'
import { useGoHome } from '../hooks/useGoHome'

/** The way back to the main menu, in the top bar of every screen that is not a main POS (leaving that one is logging out). */
export function HomeButton() {
  const { t } = useTranslation('nav')
  const goHome = useGoHome()
  return <BarButton icon={House} label={t('mainMenu')} onPress={() => void goHome()} />
}
