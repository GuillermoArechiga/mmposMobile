import { StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { staffMay } from '@/shared/lan/staffPermissions'
import { useStaffSession } from '@/shared/lan/staffSession'
import { theme } from '@/shared/theme/theme'
import { Screen } from '@/shared/ui/Screen'
import { Text } from '@/shared/ui/Text'
import { mainInventoryService } from '../services/mainInventoryService'
import { useQuickInventory } from './useQuickInventory'

/** Quick inventory on the main. Whoever may not count stock only adds what arrived: no totals and no costs. */
export function MainQuickInventory({ locationId }: { locationId: string }) {
  const { t } = useTranslation('inventory')
  const addOnly = !staffMay(
    useStaffSession((s) => s.user),
    'adjustStock'
  )
  const quick = useQuickInventory({
    scope: 'lan',
    locationId,
    addOnly,
    ...mainInventoryService
  })
  return (
    <Screen edges={[]}>
      <View style={styles.titles}>
        <Text variant="title">{t(addOnly ? 'receiveTitle' : 'quickAddTitle')}</Text>
        <Text variant="caption" tone="muted">
          {t(addOnly ? 'receiveSubtitle' : 'quickAddSubtitle')}
        </Text>
      </View>
      {quick.content}
    </Screen>
  )
}

const styles = StyleSheet.create({ titles: { gap: theme.space.xs } })
