import { StyleSheet, View } from 'react-native'
import { useRouter } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { AlertTriangle, Ban, Banknote, CheckCircle2, Package, Tag } from 'lucide-react-native'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { theme } from '@/shared/theme/theme'
import { AlertDetail, AlertRow } from '@/shared/ui/AlertRow'
import { SectionCard } from '@/shared/ui/SectionCard'
import { Text } from '@/shared/ui/Text'
import { toneColors } from '@/shared/ui/tone'
import type { Report } from '@/features/report/schemas'

/** Everything that deserves a look before closing the day, and a clear "all good" when nothing does. */
export function TodayAttention({ report }: { report: Report }) {
  const { t } = useTranslation('reportToday')
  const format = useFormatters()
  const router = useRouter()
  const go = (route: string) => () => router.navigate(route as never)
  const { cancellations, inventory, shiftSales, profit } = report
  const mismatched = shiftSales.filter((s) => s.status !== 'OPEN' && s.difference !== 0)

  const alerts = []
  if (cancellations.count > 0) {
    alerts.push(
      <AlertRow
        key="cancel"
        icon={Ban}
        tone="error"
        title={t('attention.canceled', { count: cancellations.count, amount: format.money(cancellations.amount) })}
        cta={{ label: t('attention.reviewOrders'), onPress: go('/manager/orders') }}
      >
        {cancellations.orders.slice(0, 4).map((o) => (
          <AlertDetail
            key={o.id}
            label={`${format.time(o.canceledAt)} · ${o.canceledByName}${o.reason ? ` — ${o.reason}` : ''}`}
            value={format.money(o.total)}
            valueColor={toneColors('error').fg}
          />
        ))}
      </AlertRow>
    )
  }
  if (mismatched.length > 0) {
    alerts.push(
      <AlertRow key="cash" icon={Banknote} tone="warning" title={t('attention.cashDifference', { count: mismatched.length })}>
        {mismatched.map((s) => (
          <AlertDetail
            key={s.id}
            label={s.userName}
            value={`${s.difference > 0 ? '+' : '−'}${format.money(Math.abs(s.difference))}`}
            valueColor={toneColors(s.difference < 0 ? 'error' : 'success').fg}
          />
        ))}
      </AlertRow>
    )
  }
  if (inventory.lowStockCount > 0) {
    alerts.push(
      <AlertRow
        key="stock"
        icon={Package}
        tone="warning"
        title={t('attention.lowStock', { count: inventory.lowStockCount })}
        cta={{ label: t('attention.openInventory'), onPress: go('/manager/inventory') }}
      >
        {inventory.lowStock.slice(0, 4).map((i) => (
          <AlertDetail key={i.id} label={i.name} value={`${format.number(i.quantity)} / ${format.number(i.minStock)}`} />
        ))}
      </AlertRow>
    )
  }
  if (profit.unitsWithoutCost > 0) {
    alerts.push(
      <AlertRow
        key="cost"
        icon={Tag}
        tone="warning"
        title={t('attention.noCost', { count: format.number(profit.unitsWithoutCost) })}
        cta={{ label: t('attention.addCosts'), onPress: go('/manager/items') }}
      />
    )
  }

  return (
    <SectionCard title={t('attention.title')} subtitle={t('attention.subtitle')}>
      {alerts.length === 0 ? (
        <View style={styles.clear}>
          <CheckCircle2 size={28} color={toneColors('success').fg} />
          <Text weight="semibold">{t('attention.allClear')}</Text>
          <Text variant="caption" tone="muted" style={styles.center}>
            {t('attention.allClearBody')}
          </Text>
        </View>
      ) : (
        <>
          <View style={styles.count}>
            <AlertTriangle size={13} color={toneColors('warning').fg} />
            <Text variant="caption" style={{ color: toneColors('warning').fg }}>
              {t('attention.count', { count: alerts.length })}
            </Text>
          </View>
          <View style={styles.list}>{alerts}</View>
        </>
      )}
    </SectionCard>
  )
}

const styles = StyleSheet.create({
  clear: { alignItems: 'center', gap: theme.space.sm, paddingVertical: theme.space.lg },
  center: { textAlign: 'center' },
  count: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm },
  list: { gap: theme.space.md }
})
