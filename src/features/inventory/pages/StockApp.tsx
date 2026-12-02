import { StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { INVENTORY_MIN_API_VERSION } from '@/shared/lan/pairing'
import { theme } from '@/shared/theme/theme'
import { Screen } from '@/shared/ui/Screen'
import { Text } from '@/shared/ui/Text'
import { LinkGate } from '@/features/link/components/LinkGate'
import { StaffFrame } from '@/features/pos/components/StaffFrame'
import { StaffGate } from '@/features/pos/pages/StaffGate'
import { useQuickInventory } from '../components/useQuickInventory'
import { mainInventoryService } from '../services/mainInventoryService'

/**
 * Quick inventory on the main device (D29): local only. Linked to a main → its context → an admin's or manager's PIN →
 * scan or search, then add stock or record a count. For stores and restaurants alike.
 */
export function StockApp() {
  const { t } = useTranslation('pos')
  return (
    <LinkGate minApiVersion={INVENTORY_MIN_API_VERSION} wants="inventory">
      <StaffGate roleMessage={t('stock.roleDenied')}>
        {(locationId) => (
          <StaffFrame>
            <MainQuickInventory locationId={locationId} />
          </StaffFrame>
        )}
      </StaffGate>
    </LinkGate>
  )
}

function MainQuickInventory({ locationId }: { locationId: string }) {
  const { t } = useTranslation('inventory')
  const quick = useQuickInventory({ scope: 'lan', locationId, ...mainInventoryService })
  return (
    <Screen edges={[]}>
      <View style={styles.titles}>
        <Text variant="title">{t('quickAddTitle')}</Text>
        <Text variant="caption" tone="muted">
          {t('quickAddSubtitle')}
        </Text>
      </View>
      {quick.content}
    </Screen>
  )
}

const styles = StyleSheet.create({ titles: { gap: theme.space.xs } })
