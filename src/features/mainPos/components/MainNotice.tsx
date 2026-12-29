import { StyleSheet, View } from 'react-native'
import { TriangleAlert, WifiOff, type LucideIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { theme } from '@/shared/theme/theme'
import { Text } from '@/shared/ui/Text'
import { useAuthStore } from '@/features/auth/store/useAuthStore'
import type { DeliveryOrders } from '../hooks/useDeliveryOrders'
import { useMainDataStore } from '../store/useMainDataStore'
import { DeliveryNotice } from './DeliveryNotice'
import { PrintNotice } from './PrintNotice'

/** Under the top bar of every page of the main: no internet, a licence about to stop, delivery orders, failed tickets. */
export function MainNotice({ delivery, onDelivery }: { delivery: DeliveryOrders; onDelivery: () => void }) {
  const { t } = useTranslation('mainPos')
  const signedOut = useAuthStore((s) => s.status === 'signedOut')
  const problem = useMainDataStore((s) => s.problem)
  const data = useMainDataStore((s) => s.data)
  const licence = data?.subscription
  return (
    <View>
      {problem === 'offline' && !signedOut ? <Strip icon={WifiOff} text={t('offlinePending', { count: data?.pending ?? 0 })} /> : null}
      {licence?.inGracePeriod ? (
        <Strip
          icon={TriangleAlert}
          text={t('mainAdmin:home.gracePeriod', {
            count: licence.daysLeft ?? 0
          })}
        />
      ) : null}
      <DeliveryNotice delivery={delivery} onOpen={onDelivery} />
      <PrintNotice />
    </View>
  )
}

function Strip({ icon: Icon, text }: { icon: LucideIcon; text: string }) {
  return (
    <View style={styles.strip} accessibilityLiveRegion="polite">
      <Icon size={14} color={theme.color.warning} />
      <Text variant="caption" style={styles.text}>
        {text}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  strip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space.sm,
    paddingHorizontal: theme.gutter,
    paddingVertical: theme.space.xs,
    backgroundColor: theme.color.warningTint
  },
  text: { flex: 1, color: theme.color.warning }
})
