import { useRouter } from 'expo-router'
import { History, WalletCards } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { AppScreen } from '@/features/shell/components/AppScreen'
import { ShiftBody } from '../components/ShiftBody'
import { useMain } from '../hooks/useMain'

/** The till's shift, and the way to the ones before it. */
export function ShiftPage() {
  const { t } = useTranslation('mainAdmin')
  const router = useRouter()
  const { locationId } = useMain()
  return (
    <AppScreen
      icon={WalletCards}
      hue="sky"
      title={t('menu.shifts')}
      subtitle={t('desc.shifts')}
      withLocation={false}
      actions={[
        {
          label: t('history.history'),
          icon: History,
          onPress: () => router.navigate('/main/shift-history')
        }
      ]}
    >
      <ShiftBody locationId={locationId} />
    </AppScreen>
  )
}
