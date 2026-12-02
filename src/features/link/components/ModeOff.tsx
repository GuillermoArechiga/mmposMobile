import { StyleSheet, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useTranslation } from 'react-i18next'
import { theme } from '@/shared/theme/theme'
import { Button } from '@/shared/ui/Button'
import { Card } from '@/shared/ui/Card'
import { ContentColumn } from '@/shared/ui/ContentColumn'
import { Text } from '@/shared/ui/Text'
import { useChangeMode } from '@/features/setup/hooks/useChangeMode'
import { DeviceOptions } from './DeviceOptions'

/** The phone is in a mode its main has no use for (D28): says why and offers another one, keeping the link. */
export function ModeOff({ title, body }: { title: string; body: string }) {
  const { t } = useTranslation('pos')
  const changeMode = useChangeMode()
  return (
    <SafeAreaView style={styles.safe}>
      <ContentColumn max="form">
        <Card>
          <View style={styles.body}>
            <Text variant="heading">{title}</Text>
            <Text tone="secondary">{body}</Text>
            <Button label={t('gate.changeMode')} onPress={() => void changeMode()} />
            <DeviceOptions />
          </View>
        </Card>
      </ContentColumn>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1, justifyContent: 'center', padding: theme.gutter, backgroundColor: theme.color.page },
  body: { gap: theme.space.lg }
})
