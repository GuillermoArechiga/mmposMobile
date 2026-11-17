import { ListSkeleton } from '@/shared/ui/Skeleton'
import { useMemo, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { AlertTriangle } from 'lucide-react-native'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { useProgressiveList } from '@/shared/hooks/useProgressiveList'
import { theme } from '@/shared/theme/theme'
import { Badge } from '@/shared/ui/Badge'
import { Button } from '@/shared/ui/Button'
import { Card } from '@/shared/ui/Card'
import { Chip } from '@/shared/ui/Chip'
import { EmptyState } from '@/shared/ui/StateViews'
import { QueryBoundary } from '@/shared/ui/QueryBoundary'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { toneColors } from '@/shared/ui/tone'
import type { QueryState } from '@/shared/query/queryState'
import { itemService } from '@/features/item/services/itemService'
import { useLocationStore } from '@/features/location/store/useLocationStore'
import { countLow, countOut, filterStock, stockStatus, type StatusFilter } from '../domain/stock'
import type { StockEntry } from '../schemas'
import { AdjustSheet, ThresholdsSheet } from './StockSheets'

const BADGE = { out: ['badgeOut', 'error'], low: ['badgeLow', 'warning'], ok: ['badgeOk', 'success'] } as const

/** Stock levels: out/low banner, search, low/out filters, a row per item (or variation) with Adjust and thresholds. */
export function StockList({ state, onChanged }: { state: QueryState<StockEntry[]> & { refetch: () => Promise<void> }; onChanged: () => void }) {
  const { t } = useTranslation('inventory')
  const format = useFormatters()
  const selectedLocationId = useLocationStore((s) => s.selectedLocationId)
  const locations = useLocationStore((s) => s.locations)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<StatusFilter>('all')
  const [thresholds, setThresholds] = useState<StockEntry | null>(null)
  const [adjust, setAdjust] = useState<StockEntry | null>(null)

  // "All locations" returns one row per location: name the location on each row.
  const showLocation = !selectedLocationId
  const nameById = useMemo(() => new Map(locations.map((l) => [l.id, l.name])), [locations])
  const stock = useMemo(() => state.data ?? [], [state.data])
  const rows = useMemo(
    () => filterStock(stock, { search, status, locationName: showLocation ? (id) => (id ? (nameById.get(id) ?? '—') : '—') : undefined }),
    [stock, search, status, showLocation, nameById]
  )
  // Stock rows only carry the product name, so turn a scanned barcode / SKU into the product's name before filtering.
  // An unknown code is searched as scanned.
  const scanToSearch = async (code: string) => {
    try {
      setSearch((await itemService.list({ search: code }))[0]?.name ?? code)
    } catch {
      setSearch(code)
    }
  }
  const shownRows = useProgressiveList(rows, `${search}|${status}|${selectedLocationId}`)
  const low = countLow(stock)
  const out = countOut(stock)

  const done = () => {
    setThresholds(null)
    setAdjust(null)
    onChanged()
  }

  return (
    <>
      {low > 0 || out > 0 ? (
        <View style={[styles.banner, { backgroundColor: toneColors('warning').bg }]}>
          <AlertTriangle size={15} color={toneColors('warning').fg} />
          <Text variant="caption" weight="semibold" style={[styles.flex, { color: toneColors('warning').fg }]}>
            {[out > 0 ? t('outOfStockCount', { count: out }) : null, low > 0 ? t('lowStockCount', { count: low }) : null].filter(Boolean).join(' · ')}
          </Text>
        </View>
      ) : null}

      <TextField label={t('searchPlaceholder')} value={search} onChangeText={setSearch} onScan={(code) => void scanToSearch(code)} autoCapitalize="none" autoCorrect={false} />
      <View style={styles.chips}>
        <Chip label={t('filterLowStock')} selected={status === 'low'} onPress={() => setStatus((s) => (s === 'low' ? 'all' : 'low'))} />
        <Chip label={t('filterOutOfStock')} selected={status === 'out'} onPress={() => setStatus((s) => (s === 'out' ? 'all' : 'out'))} />
      </View>

      <QueryBoundary state={state} skeleton={<ListSkeleton rows={8} />} onRetry={() => void state.refetch()}>
        {() =>
          rows.length === 0 ? (
            <EmptyState message={search || status !== 'all' ? t('noSearchResults') : t('noTrackedItems')} />
          ) : (
            <>
              {shownRows.map((entry) => {
                const [labelKey, tone] = BADGE[stockStatus(entry)]
                return (
                  <Card key={entry.id}>
                    <View style={styles.head}>
                      <View style={styles.flex}>
                        <Text weight="semibold">
                          {entry.itemName}
                          {entry.variationName ? <Text tone="muted"> · {entry.variationName}</Text> : null}
                        </Text>
                        <Text variant="caption" tone="muted">
                          {[showLocation ? entry.locationName : null, entry.categoryName].filter(Boolean).join(' · ') || '—'}
                        </Text>
                      </View>
                      <Badge label={t(labelKey)} tone={tone} />
                    </View>
                    <View style={styles.numbers}>
                      <Figure label={t('columnQty')} value={format.number(entry.quantity, 3)} strong />
                      <Figure label={t('columnMin')} value={entry.minStock === null ? '—' : format.number(entry.minStock, 3)} />
                      <Figure label={t('columnMax')} value={entry.maxStock === null ? '—' : format.number(entry.maxStock, 3)} />
                    </View>
                    <View style={styles.actions}>
                      <View style={styles.flex}>
                        <Button label={t('adjustButton')} onPress={() => setAdjust(entry)} />
                      </View>
                      <View style={styles.flex}>
                        <Button variant="outline" label={t('editThresholdsTitle')} onPress={() => setThresholds(entry)} />
                      </View>
                    </View>
                  </Card>
                )
              })}
            </>
          )
        }
      </QueryBoundary>

      <AdjustSheet entry={adjust} onClose={() => setAdjust(null)} onDone={done} />
      <ThresholdsSheet entry={thresholds} onClose={() => setThresholds(null)} onDone={done} />
    </>
  )
}

function Figure({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <View style={styles.figure}>
      <Text variant="label">{label}</Text>
      <Text variant="money" tone={strong ? 'default' : 'muted'}>
        {value}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  banner: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm, padding: theme.space.md, borderRadius: theme.radius.field },
  chips: { flexDirection: 'row', gap: theme.space.md },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: theme.space.md },
  numbers: { flexDirection: 'row', gap: theme.space.lg, marginVertical: theme.space.md },
  figure: { flex: 1 },
  actions: { flexDirection: 'row', gap: theme.space.md }
})
