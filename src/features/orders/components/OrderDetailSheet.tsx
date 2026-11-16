import { StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { paymentMethodKey } from '@/shared/format/paymentMethod'
import { theme } from '@/shared/theme/theme'
import { Badge } from '@/shared/ui/Badge'
import { Row } from '@/shared/ui/Row'
import { SectionHeader } from '@/shared/ui/SectionHeader'
import { SheetModal } from '@/shared/ui/SheetModal'
import { Text } from '@/shared/ui/Text'
import { shortOrderId, statusLabelKey, statusTone } from '../domain/orderStatus'
import type { Order } from '../schemas'

/** One order: who/where/when, its lines (removed ones marked), the totals and how it was paid. */
export function OrderDetailSheet({ order, onClose }: { order: Order | null; onClose: () => void }) {
  const { t } = useTranslation()
  const format = useFormatters()
  const statusKey = order ? statusLabelKey(order.status) : null

  return (
    <SheetModal
      visible={order !== null}
      title={order ? t('orders:orderNumber', { id: shortOrderId(order.id) }) : ''}
      onClose={onClose}
    >
      {order ? (
        <>
          <View style={styles.meta}>
            <Badge label={statusKey ? t(statusKey) : order.status} tone={statusTone(order.status)} />
            <Text variant="caption" tone="muted">
              {[order.locationName, order.tableName, format.dateTime(order.reportedAt ?? order.createdAt)]
                .filter(Boolean)
                .join(' · ')}
            </Text>
            {order.userName ? (
              <Text variant="caption" tone="muted">
                {t('orders:attendedBy')}: {order.userName}
              </Text>
            ) : null}
          </View>

          <SectionHeader title={t('orders:items')} />
          <View>
            {order.items.map((line) => {
              const removed = !line.isActive || line.deletedAt !== null
              const name = line.variationName ? `${line.name} · ${line.variationName}` : line.name
              return (
                <Row
                  key={line.id || name}
                  title={t('orders:line', { quantity: format.number(line.quantity, 3), name })}
                  subtitle={removed ? t('orders:removedLine') : format.money(line.unitPrice)}
                  right={
                    <Text variant="money" style={removed ? styles.struck : undefined}>
                      {format.money(line.total)}
                    </Text>
                  }
                />
              )
            })}
          </View>

          <View style={styles.totals}>
            <Row title={t('common:subtotal')} right={<Text>{format.money(order.subtotal)}</Text>} />
            {order.discount > 0 ? (
              <Row title={t('common:discount')} right={<Text>{format.money(-order.discount)}</Text>} />
            ) : null}
            {order.tax > 0 ? <Row title={t('common:tax')} right={<Text>{format.money(order.tax)}</Text>} /> : null}
            <Row title={t('common:total')} right={<Text variant="money">{format.money(order.total)}</Text>} />
          </View>

          {order.paymentMethods.length > 0 ? (
            <Row
              title={t('orders:payment')}
              right={
                <Text>
                  {order.paymentMethods
                    .map((method) => {
                      const key = paymentMethodKey(method)
                      return key ? t(key) : method
                    })
                    .join(', ')}
                </Text>
              }
            />
          ) : null}
        </>
      ) : null}
    </SheetModal>
  )
}

const styles = StyleSheet.create({
  meta: { gap: theme.space.sm },
  totals: { borderTopWidth: theme.borderWidth, borderTopColor: theme.color.border },
  struck: { textDecorationLine: 'line-through', color: theme.color.textMuted }
})
