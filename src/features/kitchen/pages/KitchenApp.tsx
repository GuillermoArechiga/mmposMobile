import { StyleSheet, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useTranslation } from 'react-i18next'
import { useLinkStore } from '@/shared/lan/linkStore'
import { KITCHEN_MIN_API_VERSION } from '@/shared/lan/pairing'
import { theme } from '@/shared/theme/theme'
import { Card } from '@/shared/ui/Card'
import { ContentColumn } from '@/shared/ui/ContentColumn'
import { Text } from '@/shared/ui/Text'
import { DeviceOptions } from '@/features/link/components/DeviceOptions'
import { LinkGate } from '@/features/link/components/LinkGate'
import { KitchenBoard } from './KitchenBoard'

/**
 * The kitchen display mode: a phone or tablet linked to the main with a kitchen PIN shows the kitchen board, live.
 * Nothing is stored on the device but the link, and it can read nothing but the board (the main gives a kitchen
 * device no other access). A retail main has no kitchen, so it says so instead of showing an empty board.
 */
export function KitchenApp() {
  return (
    <LinkGate minApiVersion={KITCHEN_MIN_API_VERSION} wants="kitchen">
      <KitchenForRestaurants />
    </LinkGate>
  )
}

function KitchenForRestaurants() {
  const { t } = useTranslation('kitchen')
  const posType = useLinkStore((s) => s.posType)
  if (posType?.toUpperCase() !== 'RETAIL') return <KitchenBoard />
  return (
    <SafeAreaView style={styles.safe}>
      <ContentColumn max="form">
        <Card>
          <View style={styles.body}>
            <Text variant="heading">{t('retailTitle')}</Text>
            <Text tone="secondary">{t('retailBody')}</Text>
            <DeviceOptions />
          </View>
        </Card>
      </ContentColumn>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1, justifyContent: 'center', padding: theme.gutter, backgroundColor: theme.color.page },
  body: { gap: theme.space.lg, alignItems: 'flex-start' }
})
