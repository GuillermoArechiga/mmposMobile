import { Pressable, StyleSheet, View } from 'react-native'
import { Clock, Users } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { withOpacity } from '@/shared/theme/color'
import { theme } from '@/shared/theme/theme'
import { Badge } from '@/shared/ui/Badge'
import { Text } from '@/shared/ui/Text'
import { toneColors, type Tone } from '@/shared/ui/tone'
import { kitchenStages, type KitchenStage, type TableStatus } from '../domain/orderRules'
import { elapsedLabel, TABLE_STATUSES, type FloorTable } from '../domain/tables'
import type { ActiveOrder, KitchenState, Table } from '../schemas'

/** The desktop's colours for a table: green free, red taken, amber on hold, blue waiting to pay. */
const TABLE_TONE: Record<TableStatus, Tone> = {
  FREE: 'success',
  OCCUPIED: 'error',
  HOLD: 'warning',
  BILLING: 'info'
}

/**
 * Which part of the floor is on screen: every area in view at once, in equal tiles that fill the width (an odd last one
 * takes the whole row), with the tables left in it. Nothing scrolls sideways, so no area hides past the edge.
 */
export function AreaPicker({ areas, busy, selected, onSelect, noAreaLabel }: { areas: string[]; /** Tables taken of all the area has. */ busy: Record<string, { taken: number; total: number }>; selected: string | null; onSelect: (area: string) => void; noAreaLabel: string }) {
  const { t } = useTranslation('pos')
  // A single area: there is nothing to choose.
  if (areas.length < 2) return null
  return (
    <View style={styles.areas}>
      {areas.map((area) => {
        const on = selected === area
        const { taken, total } = busy[area] ?? { taken: 0, total: 0 }
        const free = total - taken
        const label = area || noAreaLabel
        const left = free > 0 ? t('tables.areaFree', { count: free }) : t('tables.areaFull')
        return (
          <Pressable
            key={area || '-'}
            onPress={() => onSelect(area)}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            accessibilityLabel={`${label}, ${left}`}
            style={({ pressed }) => [styles.area, on ? styles.areaOn : null, pressed ? styles.pressed : null]}
          >
            <Text variant="caption" weight="semibold" numberOfLines={1} tone={on ? 'primary' : 'default'} style={styles.areaName}>
              {label}
            </Text>
            <Text variant="label" style={{ color: free > 0 ? theme.color.textMuted : theme.color.warning }}>{left}</Text>
          </Pressable>
        )
      })}
    </View>
  )
}

/**
 * The tables of the area by status, in one bar: how many of each, and a tap shows only those. "All" is always there,
 * so a filter is as easy to take off as to put on.
 */
export function StatusFilter({ counts, total, selected, onSelect }: { counts: Record<TableStatus, number>; total: number; selected: TableStatus | null; onSelect: (status: TableStatus | null) => void }) {
  const { t } = useTranslation('pos')
  const options = [{ status: null, label: t('tables.all'), count: total }, ...TABLE_STATUSES.map((status) => ({ status, label: t(`tables.status.${status}`), count: counts[status] }))]
  return (
    <View style={styles.filter} accessibilityRole="radiogroup">
      {options.map(({ status, label, count }) => {
        const on = selected === status
        const color = status ? toneColors(TABLE_TONE[status]).fg : theme.color.primary
        return (
          <Pressable
            key={status ?? 'ALL'}
            onPress={() => onSelect(on ? null : status)}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            accessibilityLabel={`${label}: ${count}`}
            style={({ pressed }) => [styles.segment, on ? { borderColor: withOpacity(color, 0.6), backgroundColor: withOpacity(color, 0.12) } : null, pressed ? styles.pressed : null]}
          >
            <View style={styles.segmentTop}>
              {status ? <View style={[styles.dot, { backgroundColor: count > 0 ? color : withOpacity(color, 0.4) }]} /> : null}
              <Text variant="money" tone={count > 0 || on ? 'default' : 'subtle'}>
                {count}
              </Text>
            </View>
            <Text variant="label" numberOfLines={1} style={on ? styles.segmentOn : null}>
              {label}
            </Text>
          </Pressable>
        )
      })}
    </View>
  )
}

const STAGE_TONE: Record<KitchenStage, Tone> = { ready: 'success', preparing: 'info', pending: 'warning', delivered: 'neutral' }

/** What the kitchen says of an order (or of a line): "Listo" when it is all in one stage, else how many in each. */
export function KitchenBadges({ progress }: { progress: Record<KitchenStage, number> | null | undefined }) {
  const { t } = useTranslation('pos')
  const stages = kitchenStages(progress)
  if (stages.length === 0) return null
  return (
    <View style={styles.stages}>
      {stages.map(({ stage, count }) => (
        <Badge key={stage} tone={STAGE_TONE[stage]} label={stages.length === 1 ? t(`tables.kitchen.${stage}`) : t(`tables.kitchen.${stage}Count`, { count })} />
      ))}
    </View>
  )
}

/** "● Occupied · 🕒 12 min": a table's status and how long its order has been open, for a screen header. */
export function StatusLine({ status, elapsed, kitchen }: { status: TableStatus; elapsed: string | null; kitchen?: KitchenState }) {
  const { t } = useTranslation('pos')
  const tone = toneColors(TABLE_TONE[status])
  return (
    <View style={styles.statusLine}>
      <View style={styles.status}>
        <View style={[styles.dot, { backgroundColor: tone.fg }]} />
        <Text variant="caption" weight="semibold" style={{ color: tone.fg }}>
          {t(`tables.status.${status}`)}
        </Text>
      </View>
      {elapsed ? (
        <View style={styles.elapsed}>
          <Clock size={12} color={theme.color.textMuted} />
          <Text variant="caption" tone="muted">
            {elapsed}
          </Text>
        </View>
      ) : null}
      <KitchenBadges progress={kitchen} />
    </View>
  )
}

/**
 * One table. The coloured edge and the status say at a glance whether it is free, taken, on hold or waiting to pay;
 * a table with an order also shows how long it has been open, its total and how many items it has.
 */
export function TableCard({ entry, now, onPress }: { entry: FloorTable<Table, ActiveOrder>; now: number; onPress: () => void }) {
  const { t } = useTranslation('pos')
  const format = useFormatters()
  const { table, order, status } = entry
  const tone = toneColors(TABLE_TONE[status])
  const free = status === 'FREE'
  const elapsed = elapsedLabel(order?.createdAt, now)
  const statusText = t(`tables.status.${status}`)

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[table.name, statusText, order ? format.money(order.total) : null].filter(Boolean).join(', ')}
      style={({ pressed }) => [
        styles.card,
        free
          ? null
          : {
              borderColor: withOpacity(tone.fg, 0.45),
              backgroundColor: withOpacity(tone.fg, 0.07)
            },
        pressed ? styles.pressed : null
      ]}
    >
      <View style={[styles.stripe, { backgroundColor: free ? withOpacity(tone.fg, 0.55) : tone.fg }]} />
      {/* The name first: it is what somebody looks for. */}
      <View style={styles.topRow}>
        <Text variant="title" numberOfLines={1} style={styles.name}>
          {table.name}
        </Text>
        {order ? null : (
          <View style={styles.seats}>
            <Users size={14} color={theme.color.textMuted} />
            <Text variant="caption" tone="muted">
              {table.seats ?? 1}
            </Text>
          </View>
        )}
      </View>
      <View style={styles.topRow}>
        <View style={styles.status}>
          <View style={[styles.dot, { backgroundColor: tone.fg }]} />
          <Text variant="caption" weight="semibold" style={{ color: tone.fg }} numberOfLines={1}>
            {statusText}
          </Text>
        </View>
        {elapsed ? (
          <View style={styles.elapsed}>
            <Clock size={12} color={theme.color.textMuted} />
            <Text variant="caption" tone="muted" numberOfLines={1}>
              {elapsed}
            </Text>
          </View>
        ) : null}
      </View>
      <KitchenBadges progress={order?.kitchen} />
      {order ? (
        <View style={styles.footer}>
          <Text variant="money" numberOfLines={1}>
            {format.money(order.total)}
          </Text>
          <Text variant="caption" tone="muted" numberOfLines={1}>
            {t('ticket.items', { count: order.itemCount })}
          </Text>
        </View>
      ) : null}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.8 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  areas: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.space.sm },
  // Two to a row on a phone, as many as fit on a tablet; growing fills the row whatever their number.
  area: {
    flexGrow: 1,
    flexBasis: 150,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.space.sm,
    paddingHorizontal: theme.space.md,
    borderRadius: theme.radius.box,
    borderWidth: theme.borderWidth,
    borderColor: theme.color.neutral
  },
  areaOn: { borderColor: theme.color.primary, backgroundColor: theme.color.primaryTint },
  areaName: { flexShrink: 1 },
  filter: {
    flexDirection: 'row',
    padding: theme.space.xs,
    borderRadius: theme.radius.box,
    borderWidth: theme.borderWidth,
    borderColor: theme.color.border,
    backgroundColor: theme.color.surface
  },
  segment: {
    flex: 1,
    minWidth: 0,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    borderRadius: theme.radius.selector,
    borderWidth: theme.borderWidth,
    borderColor: 'transparent'
  },
  segmentTop: { flexDirection: 'row', alignItems: 'center', gap: theme.space.xs },
  segmentOn: { color: theme.color.text },
  card: {
    flexGrow: 1,
    minHeight: 96,
    overflow: 'hidden',
    gap: theme.space.xs,
    paddingVertical: theme.space.md,
    paddingLeft: theme.space.lg + 4,
    paddingRight: theme.space.md,
    borderRadius: theme.radius.box,
    borderWidth: 1.5,
    borderColor: theme.color.border,
    backgroundColor: theme.color.surface
  },
  stripe: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 5 },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.space.xs
  },
  status: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  elapsed: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  stages: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.space.xs },
  statusLine: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: theme.space.md
  },
  name: { flexShrink: 1 },
  footer: { marginTop: 'auto', gap: 2 },
  seats: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6
  }
})
