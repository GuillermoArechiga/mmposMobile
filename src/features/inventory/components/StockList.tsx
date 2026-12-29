import { ListSkeleton } from '@/shared/ui/Skeleton'
import { useMemo, useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { ChevronRight, Layers, PackageX, Search, TrendingDown } from 'lucide-react-native'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { useProgressiveList } from '@/shared/hooks/useProgressiveList'
import { theme } from '@/shared/theme/theme'
import { Badge } from '@/shared/ui/Badge'
import { Card } from '@/shared/ui/Card'
import { EmptyState } from '@/shared/ui/StateViews'
import { QueryBoundary } from '@/shared/ui/QueryBoundary'
import { StatFilter } from '@/shared/ui/StatFilter'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { toneColors } from '@/shared/ui/tone'
import type { QueryState } from '@/shared/query/queryState'
import { itemService } from '@/features/item/services/itemService'
import { useEffectiveLocationId, useLocationStore } from '@/features/location/store/useLocationStore'
import { filterStock, statusCounts, stockStatus, type StatusFilter } from '../domain/stock'
import type { StockEntry } from '../schemas'
import { STATUS_LABEL, STATUS_TONE, StockItemSheet } from './StockItemSheet'
import { stockText } from './stockText'

/**
 * Stock levels: three tiles that are the filter (all / low / out, with counts), a search bar that also scans, then
 * one compact row per product (or variation). Tapping a product opens its sheet: count, add stock, alert levels.
 */
export function StockList({ state, onChanged }: { state: QueryState<StockEntry[]> & { refetch: () => Promise<void> }; onChanged: () => void }) {
  const { t } = useTranslation('inventory')
  const selectedLocationId = useEffectiveLocationId('inventory')
  const locations = useLocationStore((s) => s.locations)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<StatusFilter>('all')
  const [open, setOpen] = useState<StockEntry | null>(null)

  // "All locations" returns one row per location: name the location on each row.
  const showLocation = !selectedLocationId
  const nameById = useMemo(() => new Map(locations.map((l) => [l.id, l.name])), [locations])
  const stock = useMemo(() => state.data ?? [], [state.data])
  const counts = useMemo(() => statusCounts(stock), [stock])
  const rows = useMemo(
    () => filterStock(stock, { search, status, locationName: showLocation ? (id) => (id ? (nameById.get(id) ?? '—') : '—') : undefined }),
    [stock, search, status, showLocation, nameById]
  )
  const shownRows = useProgressiveList(rows, `${search}|${status}|${selectedLocationId}`)
  const loaded = state.data !== null

  return (
    <>
      <StatFilter
        options={[
          { value: 'all', label: t('filterAll'), count: loaded ? counts.all : undefined, icon: Layers },
          { value: 'low', label: t('filterLowStock'), count: loaded ? counts.low : undefined, tone: 'warning', icon: TrendingDown },
          { value: 'out', label: t('filterOutOfStock'), count: loaded ? counts.out : undefined, tone: 'error', icon: PackageX }
        ]}
        value={status}
        onChange={setStatus}
      />
      <TextField
        icon={Search}
        placeholder={t('searchPlaceholder')}
        value={search}
        onChangeText={setSearch}
        onClear={() => setSearch('')}
        clearLabel={t('quickClearSearch')}
        onScan={(code) => void itemService.nameForCode(code).then(setSearch)}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
      />

      <QueryBoundary state={state} skeleton={<ListSkeleton rows={8} />} onRetry={() => void state.refetch()}>
        {() =>
          rows.length === 0 ? (
            <EmptyState message={search || status !== 'all' ? t('noSearchResults') : t('noTrackedItems')} />
          ) : (
            <Card style={styles.list}>
              {shownRows.map((entry, index) => (
                <StockRow key={entry.id} entry={entry} location={showLocation ? entry.locationName : undefined} first={index === 0} onPress={() => setOpen(entry)} />
              ))}
            </Card>
          )
        }
      </QueryBoundary>

      <StockItemSheet
        entry={open}
        onClose={() => setOpen(null)}
        onDone={() => {
          setOpen(null)
          onChanged()
        }}
      />
    </>
  )
}

/** One product: a status edge, name and where / what, then the quantity with its unit and the alert level or status. */
function StockRow({ entry, location, first, onPress }: { entry: StockEntry; location?: string; first: boolean; onPress: () => void }) {
  const { t } = useTranslation('inventory')
  const format = useFormatters()
  const status = stockStatus(entry)
  const { fg } = toneColors(STATUS_TONE[status])
  const meta = [location, entry.categoryName].filter(Boolean).join(' · ')
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.row, first ? null : styles.divider, pressed ? styles.pressed : null]}
    >
      <View style={[styles.edge, { backgroundColor: status === 'ok' ? 'transparent' : fg }]} />
      <View style={styles.main}>
        <Text weight="semibold" numberOfLines={1}>
          {entry.itemName}
          {entry.variationName ? <Text tone="muted">{`  ·  ${entry.variationName}`}</Text> : null}
        </Text>
        {meta ? (
          <Text variant="caption" tone="muted" numberOfLines={1}>
            {meta}
          </Text>
        ) : null}
      </View>
      <View style={styles.right}>
        <Text variant="money" style={[styles.qty, status === 'ok' ? null : { color: fg }]}>
          {stockText(format.number, entry.quantity, entry.soldByWeight)}
        </Text>
        {status !== 'ok' ? (
          <Badge label={t(STATUS_LABEL[status])} tone={STATUS_TONE[status]} />
        ) : entry.minStock !== null ? (
          <Text variant="label">
            {t('columnMin')} {stockText(format.number, entry.minStock, entry.soldByWeight)}
          </Text>
        ) : null}
      </View>
      <ChevronRight size={16} color={theme.color.textSubtle} />
    </Pressable>
  )
}

const styles = StyleSheet.create({
  list: { padding: 0, overflow: 'hidden' },
  row: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: theme.space.md, paddingVertical: theme.space.md, paddingRight: theme.space.md },
  divider: { borderTopWidth: theme.borderWidth, borderTopColor: theme.color.border },
  pressed: { backgroundColor: theme.color.page },
  edge: { width: 3, alignSelf: 'stretch', borderTopRightRadius: 2, borderBottomRightRadius: 2 },
  main: { flex: 1, gap: 2 },
  right: { alignItems: 'flex-end', gap: 4 },
  qty: { fontSize: theme.fontSize.base }
})
