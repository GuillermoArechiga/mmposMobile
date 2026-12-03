import { Hourglass as HourglassIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { Card } from '@/shared/ui/Card'
import { Text } from '@/shared/ui/Text'
import { AppScreen } from '../components/AppScreen'

/** A menu entry whose screen has not been brought over from the web yet. */
export function ComingSoonPage({ title, backTo }: { title: string; backTo?: string }) {
  const { t } = useTranslation('nav')
  return (
    <AppScreen icon={HourglassIcon} hue="primary" title={title} withLocation={false} backTo={backTo}>
      <Card>
        <Text variant="heading">{t('comingSoon')}</Text>
        <Text tone="secondary">{t('comingSoonBody')}</Text>
      </Card>
    </AppScreen>
  )
}
