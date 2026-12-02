import { StyleSheet, View } from 'react-native'
import { Clock } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { withOpacity } from '@/shared/theme/color'
import { theme } from '@/shared/theme/theme'
import { Badge } from '@/shared/ui/Badge'
import { Text } from '@/shared/ui/Text'
import { toneColors, type Tone } from '@/shared/ui/tone'
import { elapsedLabel } from '@/features/pos/domain/tables'
import { minutesOpen, modifierText, quantityText, shortId, urgencyFor, type Urgency } from '../domain/kitchen'
import type { KitchenOrder } from '../schemas'

const URGENCY_TONE: Record<Urgency, Tone> = { ok: 'success', late: 'warning', overdue: 'error' }
const STATUS_TONE: Record<string, Tone> = { PENDING: 'warning', IN_PROGRESS: 'info' }

/**
 * One order on the board (the desktop's kitchen card): the table, how long it has waited (green, amber after 10
 * minutes, red after 20), what to cook with its changes, and the notes. Sized to be read from across the kitchen.
 */
export function KitchenOrderCard({ order, now }: { order: KitchenOrder; now: number }) {
  const { t } = useTranslation('kitchen')
  const minutes = minutesOpen(order.createdAt, now)
  const urgency = urgencyFor(minutes)
  const color = toneColors(URGENCY_TONE[urgency]).fg
  const waiting = elapsedLabel(order.createdAt, now)
  const title = order.tableName ?? t('order')

  return (
    <View
      accessible
      accessibilityLabel={`${title}, ${t(`status.${order.status}`, { defaultValue: order.status })}${waiting ? `, ${waiting}` : ''}`}
      style={[styles.card, urgency === 'ok' ? null : { borderColor: withOpacity(color, 0.6), backgroundColor: withOpacity(color, 0.06) }]}
    >
      <View style={styles.header}>
        <View style={styles.flex}>
          <Text variant="heading" numberOfLines={1}>
            {title}
          </Text>
          <Text variant="caption" tone="muted">
            #{shortId(order.id)}
          </Text>
        </View>
        <View style={styles.right}>
          <Badge label={t(`status.${order.status}`, { defaultValue: order.status })} tone={STATUS_TONE[order.status] ?? 'neutral'} />
          {waiting ? (
            <View style={styles.waiting}>
              <Clock size={13} color={color} />
              <Text variant="caption" weight="semibold" style={{ color }}>
                {waiting}
              </Text>
            </View>
          ) : null}
        </View>
      </View>

      <View style={styles.rule} />

      <View style={styles.items}>
        {order.items.length === 0 ? (
          <Text variant="caption" tone="muted">
            {t('noItems')}
          </Text>
        ) : (
          order.items.map((item) => (
            <View key={item.id} style={styles.item}>
              <Text weight="bold" style={styles.quantity}>
                {quantityText(item.quantity)}
              </Text>
              <View style={styles.flex}>
                <Text weight="semibold" style={styles.itemName}>
                  {item.name}
                  {item.variationName ? <Text tone="muted"> · {item.variationName}</Text> : null}
                </Text>
                {item.modifiers.map((modifier, i) => (
                  <Text key={i} variant="caption" tone={modifier.action === 'REMOVE' ? 'error' : 'muted'} style={styles.modifier}>
                    {modifierText(modifier)}
                  </Text>
                ))}
              </View>
            </View>
          ))
        )}
      </View>

      {order.notes ? (
        <>
          <View style={styles.rule} />
          <Text tone="secondary" style={styles.notes}>
            {order.notes}
          </Text>
        </>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  card: { gap: theme.space.md, padding: theme.space.lg, borderRadius: theme.radius.card, borderWidth: 2, borderColor: theme.color.border, backgroundColor: theme.color.surface },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: theme.space.md },
  flex: { flex: 1, minWidth: 0 },
  right: { alignItems: 'flex-end', gap: theme.space.xs },
  waiting: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  rule: { height: theme.borderWidth, backgroundColor: theme.color.border },
  items: { gap: theme.space.md },
  item: { flexDirection: 'row', gap: theme.space.sm },
  quantity: { minWidth: 34, textAlign: 'right', fontSize: 18, lineHeight: 24 },
  itemName: { fontSize: 18, lineHeight: 24 },
  modifier: { paddingTop: 2 },
  notes: { fontStyle: 'italic' }
})
