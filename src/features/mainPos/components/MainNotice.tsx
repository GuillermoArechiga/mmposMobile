import { StyleSheet, View } from 'react-native'
import { useRouter } from 'expo-router'
import { LogIn, TriangleAlert, WifiOff, type LucideIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { theme } from '@/shared/theme/theme'
import { Button } from '@/shared/ui/Button'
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
  const router = useRouter()
  const warnings = useMainDataStore((s) => s.warnings)
  const dismissWarnings = useMainDataStore((s) => s.dismissWarnings)
  return (
    <View>
      {signedOut ? <Strip icon={LogIn} text={t('sessionRefused')} action={t('signIn')} onAction={() => router.navigate('/main/device')} /> : null}
      {problem === 'offline' && !signedOut ? <Strip icon={WifiOff} text={t('offlinePending', { count: data?.pending ?? 0 })} /> : null}
      {licence?.inGracePeriod ? (
        <Strip
          icon={TriangleAlert}
          text={t('mainAdmin:home.gracePeriod', {
            count: licence.daysLeft ?? 0
          })}
        />
      ) : null}
      {warnings.length ? (
        <Strip
          icon={TriangleAlert}
          text={warnings.map((w) => t(w.field === 'sku' ? 'codeTaken.sku' : 'codeTaken.barcode', { code: w.code, owner: w.ownerName ?? '?', product: w.itemName ?? '?' })).join('\n')}
          action={t('common:close')}
          onAction={dismissWarnings}
        />
      ) : null}
      <DeliveryNotice delivery={delivery} onOpen={onDelivery} />
      <PrintNotice />
    </View>
  )
}

function Strip({ icon: Icon, text, action, onAction }: { icon: LucideIcon; text: string; action?: string; onAction?: () => void }) {
  return (
    <View style={styles.strip} accessibilityLiveRegion="polite">
      <Icon size={14} color={theme.color.warning} />
      <Text variant="caption" style={styles.text}>
        {text}
      </Text>
      {action && onAction ? <Button block={false} variant="outline" size="sm" label={action} onPress={onAction} /> : null}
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
