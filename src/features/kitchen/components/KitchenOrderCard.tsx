import { Pressable, StyleSheet, View } from 'react-native'
import { Check, ChefHat, Clock, HandPlatter, Undo2 } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { withOpacity } from '@/shared/theme/color'
import { theme } from '@/shared/theme/theme'
import { Badge } from '@/shared/ui/Badge'
import { Button } from '@/shared/ui/Button'
import { IconButton } from '@/shared/ui/IconButton'
import { Text } from '@/shared/ui/Text'
import { toneColors, type Tone } from '@/shared/ui/tone'
import { initials, isRemoval, itemMove, minutesOpen, modifierText, NEXT_STEP, quantityText, quantityWidth, shortId, urgencyFor, waitLabel, type KitchenColumn, type KitchenStep, type Urgency } from '../domain/kitchen'
import type { KitchenOrder } from '../schemas'

/** The product a tap was on, when only that one moves. */
export type MovedItem = { id: string; quantity: number | null; from: string }

const STEP_ICON = { PENDING: ChefHat, IN_PROGRESS: Check, READY: HandPlatter } as const
/** About how wide a character of a quantity is, to line up the product names. */
const QUANTITY_CHAR = 11

const URGENCY_TONE: Record<Urgency, Tone> = { ok: 'success', late: 'warning', overdue: 'error' }

/**
 * One order on the board (the desktop's kitchen card): the table, how long it has waited (green, amber after 10
 * minutes, red after 20; once ready, since when), what to cook with its changes, the notes, and one button that takes
 * it to the next column. A tap on one product moves only that one, for the quick ones. Sized to be read from across the kitchen.
 */
export function KitchenOrderCard({ order, column, now, moving, onMove }: { order: KitchenOrder; column: KitchenColumn; now: number; moving: boolean; onMove: (step: KitchenStep, item?: MovedItem) => void }) {
  const { t } = useTranslation('kitchen')
  const format = useFormatters()
  const ready = column === 'READY'
  const since = ready ? order.readyAt : order.createdAt
  const minutes = minutesOpen(since, now)
  const urgency = ready ? 'ok' : urgencyFor(minutes)
  const color = toneColors(URGENCY_TONE[urgency]).fg
  const waiting = since ? waitLabel(minutes) : null
  const title = order.tableName ?? t('order')
  const quantityStyle = { width: quantityWidth(order.items) * QUANTITY_CHAR }

  return (
    <View
      style={[styles.card, urgency === 'ok' && !ready ? null : { borderColor: withOpacity(color, 0.6), backgroundColor: withOpacity(color, 0.06) }]}
    >
      {/* Read as one; the products, the notes and the buttons after it are read (and pressed) on their own. */}
      <View
        style={styles.header}
        accessible
        accessibilityLabel={`${title}, ${t(`status.${order.status}`, { defaultValue: order.status })}${waiting ? `, ${waiting}` : ''}`}
      >
        <View style={styles.flex}>
          <Text variant="heading" numberOfLines={1}>
            {title}
          </Text>
          <Text variant="caption" tone="muted">
            #{shortId(order.id)}
            {order.createdAt ? ` · ${t('orderedAt', { time: format.time(order.createdAt) })}` : ''}
          </Text>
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
          order.items.map((item) => {
            const done = item.stage === 'READY' && !ready
            const tap = itemMove(item, column)
            const TapIcon = done || item.stage === 'IN_PROGRESS' ? Check : item.stage === 'READY' ? HandPlatter : ChefHat
            return (
              <Pressable
                key={item.id}
                onPress={() => onMove(tap.step, { id: item.id, quantity: tap.quantity, from: item.stage })}
                disabled={moving}
                accessibilityRole="button"
                accessibilityHint={t(`steps.${tap.label}`)}
                style={({ pressed }) => [styles.item, done ? styles.done : null, pressed ? styles.pressed : null]}
              >
                <Text weight="bold" style={[styles.quantity, quantityStyle]} numberOfLines={1}>
                  {quantityText(item.quantity, item.soldByWeight)}
                </Text>
                <View style={styles.flex}>
                  <Text weight="semibold" style={[styles.itemName, done ? styles.doneName : null]}>
                    {item.name}
                    {item.variationName ? <Text tone="muted"> · {item.variationName}</Text> : null}
                  </Text>
                  {column === 'IN_PROGRESS' && item.stage === 'PENDING' ? <Badge tone="warning" label={t('notStarted')} /> : null}
                  {item.modifiers.map((modifier, i) => (
                    <Text key={i} variant="caption" tone={isRemoval(modifier.action) ? 'error' : 'muted'} style={styles.modifier}>
                      {modifierText(modifier)}
                    </Text>
                  ))}
                  {item.notes ? <Text style={styles.modifier}>{item.notes}</Text> : null}
                </View>
                <View style={[styles.mark, done ? styles.marked : null]}>
                  <TapIcon size={16} color={done ? theme.color.surface : theme.color.textMuted} />
                </View>
              </Pressable>
            )
          })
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

      {order.assignedTo ? (
        <View style={styles.assigned}>
          <View style={styles.avatar}>
            <Text weight="bold" style={styles.avatarText}>
              {initials(order.assignedTo.name)}
            </Text>
          </View>
          <Text weight="semibold" numberOfLines={1} style={styles.flex}>
            {t('preparing', { name: order.assignedTo.name })}
          </Text>
        </View>
      ) : null}

      {order.items.length > 0 ? (
        <View style={styles.actions}>
          {column !== 'PENDING' ? <IconButton icon={Undo2} label={t('steps.undo')} disabled={moving} onPress={() => onMove('undo')} /> : null}
          <View style={styles.flex}>
            <Button variant={ready ? 'outline' : 'primary'} icon={STEP_ICON[column]} label={t(`steps.${NEXT_STEP[column]}`)} loading={moving} onPress={() => onMove(NEXT_STEP[column])} />
          </View>
        </View>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  card: { gap: theme.space.md, padding: theme.space.lg, borderRadius: theme.radius.card, borderWidth: 2, borderColor: theme.color.border, backgroundColor: theme.color.surface },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: theme.space.md },
  flex: { flex: 1, minWidth: 0 },
  timer: { flexDirection: 'row', alignItems: 'center', gap: theme.space.xs, paddingHorizontal: theme.space.md, paddingVertical: theme.space.sm, borderRadius: theme.radius.box, borderWidth: 1.5 },
  timerText: { fontSize: 22, lineHeight: 26, fontVariant: ['tabular-nums'] },
  rule: { height: theme.borderWidth, backgroundColor: theme.color.border },
  items: { gap: theme.space.xs },
  /** Tall enough to press with a wet hand. */
  item: { flexDirection: 'row', gap: theme.space.sm, minHeight: 44, paddingVertical: theme.space.sm },
  pressed: { opacity: 0.6 },
  mark: { width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: theme.color.border, alignItems: 'center', justifyContent: 'center' },
  marked: { backgroundColor: theme.color.success, borderColor: theme.color.success },
  done: { opacity: 0.45 },
  doneName: { textDecorationLine: 'line-through' },
  quantity: { textAlign: 'right', fontSize: 18, lineHeight: 24, fontVariant: ['tabular-nums'] },
  actions: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm },
  itemName: { fontSize: 18, lineHeight: 24 },
  modifier: { paddingTop: 2 },
  notes: { fontStyle: 'italic' },
  assigned: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md },
  avatar: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.color.primaryTint },
  avatarText: { color: theme.color.primary }
})
