import { useTranslation } from 'react-i18next'
import { INVENTORY_MIN_API_VERSION } from '@/shared/lan/pairing'
import { LinkGate } from '@/features/link/components/LinkGate'
import { StaffFrame } from '@/features/pos/components/StaffFrame'
import { StaffGate } from '@/features/pos/pages/StaffGate'
import { MainQuickInventory } from '../components/MainQuickInventory'

/**
 * Quick inventory on the main device (D29): local only. Linked to a main → its context → the PIN of someone who
 * may receive goods or count → scan or search, then add stock or record a count. For stores and restaurants alike.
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
