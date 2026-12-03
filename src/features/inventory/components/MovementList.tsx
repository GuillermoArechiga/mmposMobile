import { ListSkeleton } from '@/shared/ui/Skeleton'
import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { ArrowLeftRight, ListFilter, PackagePlus, ShoppingCart, SlidersHorizontal, Trash2, type LucideIcon } from 'lucide-react-native'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { queryKey } from '@/shared/query/queryState'
import { withOpacity } from '@/shared/theme/color'
import { theme } from '@/shared/theme/theme'
import { Card } from '@/shared/ui/Card'
import { ChoicePicker } from '@/shared/ui/ChoicePicker'
import { Pager } from '@/shared/ui/Pager'
import { QueryBoundary } from '@/shared/ui/QueryBoundary'
import { Text } from '@/shared/ui/Text'
import { toneColors } from '@/shared/ui/tone'
import { useLocationStore } from '@/features/location/store/useLocationStore'
import { localDay } from '@/features/order/domain/orderFilters'
import { MOVEMENTS_PAGE_SIZE, MOVEMENT_TYPES, TYPE_LABEL_KEY, TYPE_TONE, formatMovementQty, groupByDay, movementDirection, movementsPage, movementsPages, systemReasonKey } from '../domain/movements'
import type { Movement } from '../schemas'
import { inventoryService } from '../services/inventoryService'

const ALL = 'ALL'
type TypeFilter = typeof ALL | (typeof MOVEMENT_TYPES)[number]

const TYPE_ICON: Record<string, LucideIcon> = { RESTOCK: PackagePlus, SALE: ShoppingCart, ADJUSTMENT: SlidersHorizontal, WASTE: Trash2, TRANSFER: ArrowLeftRight }

/** Movement history: a type picker, then the movements newest first, grouped by day, paged. */
export function MovementList() {
  const { t } = useTranslation('inventory')
  const { t: tCommon } = useTranslation('common')
  const format = useFormatters()
  const locationId = useLocationStore((s) => s.selectedLocationId)
  const [type, setType] = useState<TypeFilter>(ALL)
  const [offset, setOffset] = useState(0)
  const typeParam = type === ALL ? null : type

  const state = useLiveQuery({
    cacheKey: queryKey(locationId ?? 'all', 'movements', { type: typeParam, offset }),
    fetcher: () => inventoryService.movements({ locationId, type: typeParam, offset, limit: MOVEMENTS_PAGE_SIZE })
  })

  const dayLabel = (day: string) => (day === localDay(0) ? tCommon('today') : day === localDay(-1) ? tCommon('yesterday') : day ? format.date(`${day}T12:00:00`) : '—')

  return (
    <>
      <ChoicePicker<TypeFilter>
        icon={ListFilter}
        title={t('movementType')}
        options={[{ value: ALL, label: t('allTypes'), short: t('allTypesShort') }, ...MOVEMENT_TYPES.map((mt) => ({ value: mt, label: t(TYPE_LABEL_KEY[mt]), dot: toneColors(TYPE_TONE[mt]).fg }))]}
        value={type}
        onChange={(next) => {
          setType(next)
          setOffset(0)
        }}
        detail={state.data ? String(state.data.total) : undefined}
      />
      <QueryBoundary state={state} skeleton={<ListSkeleton rows={8} />} onRetry={() => void state.refetch()} isEmpty={(d) => d.movements.length === 0} emptyMessage={t('noMovements')}>
        {(data) => (
          <>
            {groupByDay(data.movements).map((group) => (
              <View key={group.day || 'unknown'} style={styles.group}>
                <Text variant="label" weight="semibold" style={styles.day}>
                  {dayLabel(group.day).toUpperCase()}
                </Text>
                <Card style={styles.flush}>
                  {group.rows.map((m, index) => (
                    <MovementRow key={m.id} movement={m} first={index === 0} />
                  ))}
                </Card>
              </View>
            ))}
            <Pager
              page={movementsPage(offset)}
              pages={movementsPages(data.total)}
              label={t('pageOf', { current: movementsPage(offset), total: movementsPages(data.total) })}
              caption={t('totalMovements', { count: data.total })}
              onSelect={(page) => setOffset((page - 1) * MOVEMENTS_PAGE_SIZE)}
              disabled={state.refreshing}
            />
          </>
        )}
      </QueryBoundary>
    </>
  )
}

/** Type icon, product, time · who · why, and the signed amount (green in, red out) with the stock it left. */
function MovementRow({ movement: m, first }: { movement: Movement; first: boolean }) {
  const { t } = useTranslation('inventory')
  const format = useFormatters()
  const tone = TYPE_TONE[m.type] ?? 'neutral'
  const { fg } = toneColors(tone)
  const Icon = TYPE_ICON[m.type] ?? SlidersHorizontal
  const reasonKey = systemReasonKey(m.reason)
  const direction = movementDirection(m.quantity)
  const amountColor = direction === 'in' ? toneColors('success').fg : direction === 'out' ? toneColors('error').fg : theme.color.textSecondary
  const meta = [m.createdAt ? format.time(m.createdAt) : null, TYPE_LABEL_KEY[m.type] ? t(TYPE_LABEL_KEY[m.type]) : m.type, m.createdByName].filter(Boolean).join(' · ')

  return (
    <View style={[styles.row, first ? null : styles.divider]}>
      <View style={[styles.icon, { backgroundColor: withOpacity(fg, 0.12) }]}>
        <Icon size={16} color={fg} />
      </View>
      <View style={styles.main}>
        <Text weight="semibold" numberOfLines={1}>
          {m.itemName}
          {m.variationName ? <Text tone="muted">{`  ·  ${m.variationName}`}</Text> : null}
        </Text>
        <Text variant="caption" tone="muted" numberOfLines={1}>
          {meta}
        </Text>
        {m.reason ? (
          <Text variant="caption" tone="subtle" numberOfLines={2}>
            {reasonKey ? t(reasonKey) : m.reason}
          </Text>
        ) : null}
      </View>
      <View style={styles.right}>
        <Text variant="money" style={[styles.amount, { color: amountColor }]}>
          {formatMovementQty(m.quantity)}
        </Text>
        {m.newQuantity !== null ? <Text variant="label">{`→ ${format.number(m.newQuantity, 3)}`}</Text> : null}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  group: { gap: theme.space.sm },
  day: { letterSpacing: 1.2, paddingHorizontal: theme.space.xs },
  flush: { padding: 0, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: theme.space.md, paddingHorizontal: theme.space.lg, paddingVertical: theme.space.md },
  divider: { borderTopWidth: theme.borderWidth, borderTopColor: theme.color.border },
  icon: { width: 34, height: 34, borderRadius: theme.radius.box, alignItems: 'center', justifyContent: 'center' },
  main: { flex: 1, gap: 2 },
  right: { alignItems: 'flex-end', gap: 2 },
  amount: { fontSize: theme.fontSize.base }
})
