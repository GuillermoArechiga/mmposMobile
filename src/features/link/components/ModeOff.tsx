import { StyleSheet, View } from 'react-native'
import { House } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { theme } from '@/shared/theme/theme'
import { Button } from '@/shared/ui/Button'
import { Card } from '@/shared/ui/Card'
import { Screen } from '@/shared/ui/Screen'
import { Text } from '@/shared/ui/Text'
import { useGoHome } from '@/features/setup/hooks/useGoHome'
import { LinkTopBar } from './LinkTopBar'

/** The phone is in a mode its main has no use for (D28): says why and offers the others, keeping the link. */
export function ModeOff({ title, body }: { title: string; body: string }) {
  const { t } = useTranslation('nav')
  const goHome = useGoHome()
  return (
    <Screen header={<LinkTopBar />}>
      <Card>
        <View style={styles.body}>
          <Text variant="heading">{title}</Text>
          <Text tone="secondary">{body}</Text>
          <Button icon={House} label={t('goToMainMenu')} onPress={() => void goHome()} />
        </View>
      </Card>
    </Screen>
  )
}

const styles = StyleSheet.create({ body: { gap: theme.space.lg } })
