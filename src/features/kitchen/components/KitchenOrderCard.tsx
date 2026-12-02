import { StyleSheet, View } from 'react-native'
import { ChefHat, Clock } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { withOpacity } from '@/shared/theme/color'
import { theme } from '@/shared/theme/theme'
import { Badge } from '@/shared/ui/Badge'
import { Button } from '@/shared/ui/Button'
import { Text } from '@/shared/ui/Text'
import { toneColors, type Tone } from '@/shared/ui/tone'
import { initials, isRemoval, minutesOpen, modifierText, quantityText, shortId, urgencyFor, waitLabel, type Urgency } from '../domain/kitchen'
import type { KitchenOrder } from '../schemas'

const URGENCY_TONE: Record<Urgency, Tone> = { ok: 'success', late: 'warning', overdue: 'error' }
const STATUS_TONE: Record<string, Tone> = { PENDING: 'warning', IN_PROGRESS: 'info' }

/**
 * One order on the board (the desktop's kitchen card): the table, how long it has waited (green, amber after 10
 * minutes, red after 20), what to cook with its changes, and the notes. Sized to be read from across the kitchen.
 */
export function KitchenOrderCard({ order, now, onTake, onRelease }: { order: KitchenOrder; now: number; onTake?: () => void; onRelease?: () => void }) {
  const { t } = useTranslation('kitchen')
  const { t: tUser } = useTranslation('user')
  const format = useFormatters()
  const minutes = minutesOpen(order.createdAt, now)
  const urgency = urgencyFor(minutes)
  const color = toneColors(URGENCY_TONE[urgency]).fg
  const waiting = order.createdAt ? waitLabel(minutes) : null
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
            {order.createdAt ? ` · ${t('orderedAt', { time: format.time(order.createdAt) })}` : ''}
          </Text>
          <View style={styles.statusRow}>
            <Badge label={t(`status.${order.status}`, { defaultValue: order.status })} tone={STATUS_TONE[order.status] ?? 'neutral'} />
          </View>
        </View>
        {/* How long the customer has waited: the number the kitchen watches, so it is big and takes the urgency colour. */}
        {waiting ? (
          <View style={[styles.timer, { backgroundColor: withOpacity(color, 0.16), borderColor: withOpacity(color, 0.5) }]} accessibilityLabel={waiting}>
            <Clock size={20} color={color} />
            <Text weight="bold" style={[styles.timerText, { color }]}>
              {waiting}
            </Text>
          </View>
        ) : null}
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
                  <Text key={i} variant="caption" tone={isRemoval(modifier.action) ? 'error' : 'muted'} style={styles.modifier}>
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

      {/* Who has it, or a button to take it (with the cook's own PIN). */}
      {onTake || order.assignedTo ? <View style={styles.rule} /> : null}
      {order.assignedTo ? (
        <View style={styles.assigned}>
          <View style={styles.avatar}>
            <Text weight="bold" style={styles.avatarText}>
              {initials(order.assignedTo.name)}
            </Text>
          </View>
          <View style={styles.flex}>
            <Text weight="semibold" numberOfLines={1}>
              {t('assign.preparing', { name: order.assignedTo.name })}
            </Text>
            {order.assignedTo.role ? (
              <Text variant="caption" tone="muted" numberOfLines={1}>
                {tUser(`roles.${order.assignedTo.role}`, { defaultValue: order.assignedTo.role })}
              </Text>
            ) : null}
          </View>
          {onRelease ? <Button variant="ghost" size="sm" block={false} label={t('assign.release')} onPress={onRelease} /> : null}
        </View>
      ) : onTake ? (
        <Button variant="outline" icon={ChefHat} label={t('assign.take')} onPress={onTake} />
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  card: { gap: theme.space.md, padding: theme.space.lg, borderRadius: theme.radius.card, borderWidth: 2, borderColor: theme.color.border, backgroundColor: theme.color.surface },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: theme.space.md },
  flex: { flex: 1, minWidth: 0 },
  statusRow: { flexDirection: 'row', paddingTop: theme.space.xs },
  timer: { flexDirection: 'row', alignItems: 'center', gap: theme.space.xs, paddingHorizontal: theme.space.md, paddingVertical: theme.space.sm, borderRadius: theme.radius.box, borderWidth: 1.5 },
  timerText: { fontSize: 22, lineHeight: 26, fontVariant: ['tabular-nums'] },
  rule: { height: theme.borderWidth, backgroundColor: theme.color.border },
  items: { gap: theme.space.md },
  item: { flexDirection: 'row', gap: theme.space.sm },
  quantity: { minWidth: 34, textAlign: 'right', fontSize: 18, lineHeight: 24 },
  itemName: { fontSize: 18, lineHeight: 24 },
  modifier: { paddingTop: 2 },
  notes: { fontStyle: 'italic' },
  assigned: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md },
  avatar: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.color.primaryTint },
  avatarText: { color: theme.color.primary }
})
