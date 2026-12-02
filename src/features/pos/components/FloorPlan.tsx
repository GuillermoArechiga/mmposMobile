import { useMemo, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, View } from 'react-native'
import Svg, { Line, Path } from 'react-native-svg'
import { Leaf } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { withOpacity } from '@/shared/theme/color'
import { theme } from '@/shared/theme/theme'
import { Text } from '@/shared/ui/Text'
import { toneColors } from '@/shared/ui/tone'
import { chairPositions, contentBox, floorFor, parseLayout, planScale, type Box, type FloorElement } from '../domain/floorPlan'
import type { TableStatus } from '../domain/orderRules'
import { elapsedLabel, type FloorTable } from '../domain/tables'
import type { ActiveOrder, Table } from '../schemas'
import { TABLE_TONE } from './TableCards'

type Entry = FloorTable<Table, ActiveOrder>

type Props = {
  /** The area's saved plan (JSON text from the main POS), or null: then the tables are simply laid out in a grid. */
  layout: string | null
  entries: Entry[]
  now: number
  /** Status filter: other tables fade out instead of disappearing, so the room keeps its shape. */
  status: TableStatus | null
  onOpen: (entry: Entry) => void
}

/**
 * An area's floor plan as designed on the main POS, read-only: the room (bar, walls, doors...) with every table where
 * it really is, coloured by its status. Tapping a table opens it. The used part of the room fills the width; a large
 * room scrolls sideways rather than shrinking tables below a tappable size.
 */
export function FloorPlan({ layout, entries, now, status, onOpen }: Props) {
  const [width, setWidth] = useState(0)
  const tablesKey = entries.map((e) => `${e.table.id}:${e.table.seats ?? ''}`).join(',')
  const byId = useMemo(() => new Map(entries.map((e) => [e.table.id, e])), [entries])
  // Rebuilt when the plan or the set of tables changes, not on every order update.
  const elements = useMemo(
    () =>
      floorFor(
        parseLayout(layout),
        entries.map((e) => e.table)
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [layout, tablesKey]
  )
  const box = useMemo(() => contentBox(elements), [elements])
  const scale = width > 0 ? planScale(box, width) : 0
  const planW = box.w * scale

  const plan = (
    <View style={[styles.plan, { width: planW, height: box.h * scale }]}>
      {elements.map((el) => {
        const entry = el.kind === 'table' ? byId.get(el.tableId ?? '') : undefined
        if (el.kind === 'table') {
          if (!entry) return null
          return <TableShape key={el.id} el={el} box={box} scale={scale} entry={entry} now={now} dimmed={status !== null && entry.status !== status} onPress={() => onOpen(entry)} />
        }
        return <Decor key={el.id} el={el} box={box} scale={scale} />
      })}
    </View>
  )

  return (
    <View style={styles.frame} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {scale === 0 ? null : planW > width + 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {plan}
        </ScrollView>
      ) : (
        plan
      )}
    </View>
  )
}

/** Screen position of an element: the room's used part starts at 0,0. */
const place = (el: FloorElement, box: Box, scale: number) => ({
  left: (el.x - box.x) * scale,
  top: (el.y - box.y) * scale,
  width: el.w * scale,
  height: el.h * scale
})

function TableShape({ el, box, scale, entry, now, dimmed, onPress }: { el: FloorElement; box: Box; scale: number; entry: Entry; now: number; dimmed: boolean; onPress: () => void }) {
  const { t } = useTranslation('pos')
  const format = useFormatters()
  const { table, order, status } = entry
  const tone = toneColors(TABLE_TONE[status]).fg
  const free = status === 'FREE'
  const pos = place(el, box, scale)
  const small = Math.min(pos.width, pos.height) < 52
  const elapsed = elapsedLabel(order?.createdAt, now)
  const radius = el.shape === 'round' || el.shape === 'oval' || el.shape === 'stool' ? Math.max(pos.width, pos.height) : 10
  const chairs = chairPositions(el.shape ?? 'square', el.w, el.h, table.seats)

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[table.name, t(`tables.status.${status}`), order ? format.money(order.total) : null].filter(Boolean).join(', ')}
      style={({ pressed }) => [styles.abs, pos, dimmed ? styles.dimmed : null, pressed ? styles.pressed : null]}
    >
      <View style={[StyleSheet.absoluteFill, { transform: [{ rotate: `${el.r}deg` }] }]}>
        {chairs.map((c, i) => (
          <View
            key={i}
            style={[
              styles.chair,
              {
                left: c.x * scale,
                top: c.y * scale,
                width: c.size * scale,
                height: c.size * scale,
                borderRadius: 4 * scale
              }
            ]}
          />
        ))}
        {el.shape === 'booth' ? <View style={[styles.bench, { top: -14 * scale, height: 12 * scale }]} /> : null}
        <View
          style={[
            StyleSheet.absoluteFill,
            styles.top,
            {
              borderRadius: radius,
              borderColor: free ? withOpacity(tone, 0.7) : tone,
              backgroundColor: free ? theme.color.surface : withOpacity(tone, 0.16)
            }
          ]}
        />
      </View>
      {/* Upright text, whatever the table's rotation */}
      <View style={styles.center} pointerEvents="none">
        <Text weight="bold" numberOfLines={1} style={[styles.name, small ? styles.nameSmall : null, free ? null : { color: tone }]}>
          {table.name}
        </Text>
        {order && !small ? (
          <>
            <Text weight="semibold" numberOfLines={1} style={styles.total}>
              {format.money(order.total)}
            </Text>
            {elapsed ? (
              <Text numberOfLines={1} style={styles.elapsed}>
                {elapsed}
              </Text>
            ) : null}
          </>
        ) : null}
      </View>
    </Pressable>
  )
}

function Decor({ el, box, scale }: { el: FloorElement; box: Box; scale: number }) {
  const pos = place(el, box, scale)
  const turn = { transform: [{ rotate: `${el.r}deg` }] }

  if (el.kind === 'zone') {
    return (
      <View style={[styles.abs, pos]} pointerEvents="none">
        <View style={[StyleSheet.absoluteFill, styles.zone, turn]} />
        {el.label ? (
          <Text weight="semibold" numberOfLines={1} style={styles.zoneLabel}>
            {el.label.toUpperCase()}
          </Text>
        ) : null}
      </View>
    )
  }
  if (el.kind === 'label') {
    return (
      <View style={[styles.abs, styles.center, pos]} pointerEvents="none">
        <Text weight="bold" numberOfLines={1} style={styles.labelText}>
          {el.label ?? ''}
        </Text>
      </View>
    )
  }
  if (el.kind === 'door') {
    // The door's leaf along one side and the quarter circle it sweeps.
    return (
      <View style={[styles.abs, pos, turn]} pointerEvents="none">
        <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
          <Line x1="2" y1="98" x2="2" y2="0" stroke={theme.color.textSecondary} strokeWidth={4} vectorEffect="non-scaling-stroke" />
          <Path d="M2 0 A98 98 0 0 1 100 98" fill="none" stroke={theme.color.textMuted} strokeWidth={1.5} strokeDasharray="5 4" vectorEffect="non-scaling-stroke" />
        </Svg>
      </View>
    )
  }
  const look = {
    bar: styles.bar,
    wall: styles.wall,
    window: styles.window,
    plant: styles.plant
  }[el.kind as 'bar' | 'wall' | 'window' | 'plant']
  return (
    <View style={[styles.abs, pos]} pointerEvents="none">
      <View style={[StyleSheet.absoluteFill, styles.center, look, turn]}>{el.kind === 'plant' ? <Leaf size={Math.min(pos.width, pos.height) * 0.5} color={theme.color.success} /> : null}</View>
      {el.kind === 'bar' && el.label ? (
        <View style={[StyleSheet.absoluteFill, styles.center]}>
          <Text weight="semibold" numberOfLines={1} style={styles.barText}>
            {el.label}
          </Text>
        </View>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  frame: {
    width: '100%',
    borderRadius: theme.radius.box,
    borderWidth: theme.borderWidth,
    borderColor: theme.color.border,
    backgroundColor: withOpacity(theme.color.chrome, 0.35),
    overflow: 'hidden'
  },
  plan: { position: 'relative' },
  abs: { position: 'absolute' },
  center: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 2
  },
  pressed: { opacity: 0.75, transform: [{ scale: 0.97 }] },
  dimmed: { opacity: 0.25 },
  chair: {
    position: 'absolute',
    backgroundColor: withOpacity(theme.color.text, 0.15)
  },
  bench: {
    position: 'absolute',
    left: 0,
    right: 0,
    borderTopLeftRadius: 6,
    borderTopRightRadius: 6,
    backgroundColor: withOpacity(theme.color.text, 0.25)
  },
  top: { borderWidth: 2 },
  name: { fontSize: 12, lineHeight: 15 },
  nameSmall: { fontSize: 10, lineHeight: 12 },
  total: { fontSize: 11, lineHeight: 14, fontVariant: ['tabular-nums'] },
  elapsed: { fontSize: 9, lineHeight: 11, color: theme.color.textMuted },
  zone: {
    borderRadius: 14,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: withOpacity(theme.color.primary, 0.35),
    backgroundColor: withOpacity(theme.color.primary, 0.05)
  },
  zoneLabel: {
    position: 'absolute',
    left: 8,
    top: 5,
    fontSize: 9,
    letterSpacing: 0.6,
    color: withOpacity(theme.color.primary, 0.75)
  },
  labelText: { fontSize: 13, color: theme.color.textSecondary },
  bar: {
    borderRadius: 8,
    backgroundColor: withOpacity(theme.color.neutral, 0.9)
  },
  barText: { fontSize: 11, color: theme.color.on.neutral },
  wall: {
    borderRadius: 2,
    backgroundColor: withOpacity(theme.color.text, 0.7)
  },
  window: {
    borderTopWidth: 1.5,
    borderBottomWidth: 1.5,
    borderColor: withOpacity(theme.color.info, 0.7),
    backgroundColor: withOpacity(theme.color.info, 0.2)
  },
  plant: {
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: withOpacity(theme.color.success, 0.5),
    backgroundColor: withOpacity(theme.color.success, 0.18)
  }
})
