import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native'
import { Check, CheckCheck, ChefHat, Clock, HandPlatter, Undo2 } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { withOpacity } from '@/shared/theme/color'
import { theme } from '@/shared/theme/theme'
import { Badge } from '@/shared/ui/Badge'
import { Button } from '@/shared/ui/Button'
import { IconButton } from '@/shared/ui/IconButton'
import { Text } from '@/shared/ui/Text'
import { toneColors, type Tone } from '@/shared/ui/tone'
import { Avatar } from '@/shared/ui/Avatar'
import { cardButton, comesInParts, initials, isRemoval, itemMove, minutesOpen, modifierText, NEXT_STEP, quantityText, quantityWidth, shortId, splitItems, urgencyFor, waitLabel, type KitchenColumn, type KitchenStep, type Urgency } from '../domain/kitchen'
import type { KitchenItem, KitchenOrder } from '../schemas'

/** The product a tap was on, when only that one moves. */
export type MovedItem = { id: string; quantity: number | null; from: string }

const STEP_ICON = { PENDING: ChefHat, IN_PROGRESS: Check, READY: HandPlatter } as const
/** About how wide a character of a quantity is, to line up the product names. */
const QUANTITY_CHAR = 13
/** The most the app's texts grow (shared/ui/Text). */
const MAX_TEXT_SCALE = 1.6

const URGENCY_TONE: Record<Urgency, Tone> = { ok: 'success', late: 'warning', overdue: 'error' }

/**
 * One order on the board (the desktop's kitchen card): the table, how long it has waited (green, amber after 10
 * minutes, red after 20; once ready, since when), what to cook with its changes, the notes, and one button that takes
 * it to the next column. A tap on one product moves only that one, all of it; what is done goes apart, below. Sized to be read from across the kitchen.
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
  // Wide enough for the widest quantity at the text size of the phone, so the names line up and none is cut.
  const scale = Math.min(useWindowDimensions().fontScale, MAX_TEXT_SCALE)
  const quantityStyle = { minWidth: quantityWidth(order.items) * QUANTITY_CHAR * scale }
  const { left, done } = splitItems(order.items, column)

  /** A product: a tap anywhere on it moves all of it. Several being prepared can also come out one at a time. */
  const row = (item: KitchenItem) => {
    const isDone = item.stage === 'READY' && !ready
    const { step, label } = itemMove(item, column)
    const Icon = isDone ? Undo2 : item.stage === 'READY' ? HandPlatter : item.stage === 'PENDING' ? ChefHat : Check
    const move = (quantity: number | null = null) => onMove(step, { id: item.id, quantity, from: item.stage })
    return (
      <View key={item.id} style={styles.item}>
        <Pressable
          onPress={() => move()}
          disabled={moving}
          accessibilityRole="button"
          accessibilityHint={t(isDone ? 'steps.backToPreparing' : `steps.${label}`)}
          style={({ pressed }) => [styles.product, pressed ? styles.pressed : null]}
        >
          <Text weight="bold" tone={isDone ? 'muted' : 'default'} style={[styles.quantity, quantityStyle]} numberOfLines={1}>
            {quantityText(item.quantity, item.soldByWeight)}
          </Text>
          <View style={styles.flex}>
            <Text weight={isDone ? 'medium' : 'semibold'} tone={isDone ? 'muted' : 'default'} style={styles.itemName}>
              {item.name}
              {item.variationName ? <Text tone="muted"> · {item.variationName}</Text> : null}
            </Text>
            {column === 'IN_PROGRESS' && item.stage === 'PENDING' ? <Badge tone="warning" label={t('notStarted')} /> : null}
            {isDone
              ? null
              : item.modifiers.map((modifier, i) => (
                  <Text key={i} variant="caption" tone={isRemoval(modifier.action) ? 'error' : 'muted'} style={styles.modifier}>
                    {modifierText(modifier)}
                  </Text>
                ))}
            {item.notes && !isDone ? <Text style={styles.modifier}>{item.notes}</Text> : null}
          </View>
        </Pressable>
        {comesInParts(item) ? (
          <Pressable onPress={() => move(1)} disabled={moving} accessibilityRole="button" accessibilityLabel={`${t('steps.oneReady')}: ${item.name}`} style={({ pressed }) => [styles.one, pressed ? styles.pressed : null]}>
            <Text variant="caption" weight="semibold">
              {t('steps.one')}
            </Text>
          </Pressable>
        ) : null}
        {/* The same tap as the product's, where the thumb expects it; read out once. */}
        <Pressable onPress={() => move()} disabled={moving} accessible={false} style={({ pressed }) => [styles.mark, isDone ? styles.back : null, pressed ? styles.pressed : null]}>
          <Icon size={20} color={isDone ? theme.color.textMuted : theme.color.primary} />
        </Pressable>
      </View>
    )
  }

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
          left.map(row)
        )}
        {/* What is done goes apart, so what is left is all there is to look at. */}
        {done.length > 0 ? (
          <View style={styles.doneBlock}>
            <View style={styles.doneTitle}>
              <CheckCheck size={16} color={theme.color.success} />
              <Text variant="caption" weight="semibold" style={styles.doneText}>
                {t('alreadyDone')}
              </Text>
            </View>
            {done.map(row)}
          </View>
        ) : null}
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
          <Avatar initials={initials(order.assignedTo.name)} />
          <Text weight="semibold" numberOfLines={1} style={styles.flex}>
            {t('preparing', { name: order.assignedTo.name })}
          </Text>
        </View>
      ) : null}

      {order.items.length > 0 ? (
        <View style={styles.actions}>
          {column !== 'PENDING' ? <IconButton icon={Undo2} label={t('steps.undo')} disabled={moving} onPress={() => onMove('undo')} /> : null}
          <View style={styles.flex}>
            <Button variant={ready ? 'outline' : 'primary'} icon={STEP_ICON[column]} label={t(`steps.${cardButton(column, left.length)}`)} loading={moving} onPress={() => onMove(NEXT_STEP[column])} />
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
  items: { gap: theme.space.sm },
  /** Tall enough to press with a wet hand. */
  item: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm, minHeight: 48 },
  product: { flex: 1, minWidth: 0, flexDirection: 'row', paddingVertical: theme.space.md, gap: theme.space.sm },
  pressed: { opacity: 0.6 },
  one: { minHeight: 44, justifyContent: 'center', paddingHorizontal: theme.space.md, borderRadius: theme.radius.field, borderWidth: theme.borderWidth, borderColor: theme.color.neutral },
  mark: { width: 44, height: 44, borderRadius: theme.radius.field, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.color.primaryTint },
  back: { backgroundColor: 'transparent' },
  doneBlock: { marginTop: theme.space.xs, paddingTop: theme.space.md, borderTopWidth: theme.borderWidth, borderTopColor: theme.color.neutral },
  doneTitle: { flexDirection: 'row', alignItems: 'center', gap: theme.space.xs },
  doneText: { color: theme.color.success },
  quantity: { textAlign: 'right', fontSize: 18, lineHeight: 24, fontVariant: ['tabular-nums'] },
  actions: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm },
  itemName: { fontSize: 18, lineHeight: 24 },
  modifier: { paddingTop: 2 },
  notes: { fontStyle: 'italic' },
  assigned: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md }
})
