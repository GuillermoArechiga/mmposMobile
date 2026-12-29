import { StyleSheet, View } from 'react-native'
import { Truck } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { theme } from '@/shared/theme/theme'
import { Alert } from '@/shared/ui/Alert'
import { Button } from '@/shared/ui/Button'
import type { DeliveryOrders } from '../hooks/useDeliveryOrders'

/** Stays on screen while an order waits. Without `onOpen` the till is locked and it only says so. */
export function DeliveryNotice({ delivery, onOpen }: { delivery: DeliveryOrders; onOpen?: () => void }) {
  const { t } = useTranslation('deliveryPlatform')
  const { orders, waiting, canceled, dismissCanceled } = delivery
  if (!canceled.length && !orders.length) return null

  return (
    <View style={styles.box}>
      {canceled.length ? (
        <>
          <Alert message={t('notification.canceled', { orders: canceled.map((n) => `#${n}`).join(', ') })} />
          <Button variant="outline" size="sm" label={t('notification.understood')} onPress={dismissCanceled} />
        </>
      ) : null}
      {waiting && !onOpen ? <Alert kind="warning" message={t('notification.locked', { count: waiting })} /> : null}
      {onOpen && orders.length ? (
        <Button
          variant={waiting ? 'primary' : 'ghost'}
          size="sm"
          icon={Truck}
          label={t(waiting ? 'notification.bannerText' : 'notification.open', { count: waiting || orders.length })}
          onPress={onOpen}
        />
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  box: { alignSelf: 'stretch', gap: theme.space.sm, paddingHorizontal: theme.gutter, paddingVertical: theme.space.sm }
})
