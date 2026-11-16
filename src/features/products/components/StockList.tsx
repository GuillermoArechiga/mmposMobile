import { useEffect, useMemo, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { queryKey } from '@/shared/query/queryState'
import { theme } from '@/shared/theme/theme'
import { Badge } from '@/shared/ui/Badge'
import { Button } from '@/shared/ui/Button'
import { Card } from '@/shared/ui/Card'
import { Chip } from '@/shared/ui/Chip'
import { EmptyState } from '@/shared/ui/StateViews'
import { QueryBoundary } from '@/shared/ui/QueryBoundary'
import { Row } from '@/shared/ui/Row'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { useManagerScope } from '@/features/manager/hooks/useManagerScope'
import { isLowStock, stockRowName, stockTone } from '../domain/stock'
import { filterStock } from '../domain/stockFilter'
import { productsService } from '../services/productsService'
import type { StockRow } from '../schemas'
import { StockSheet } from './StockSheet'

const PAGE = 50

/** Stock at the selected location: search, "low stock only", tap a row to see movements or adjust. */
export function StockList({ refreshKey }: { refreshKey: number }) {
  const { t } = useTranslation('products')
  const format = useFormatters()
  const { locationId, ready, scope } = useManagerScope()
  const [search, setSearch] = useState('')
  const [lowOnly, setLowOnly] = useState(false)
  const [shown, setShown] = useState(PAGE)
  const [selected, setSelected] = useState<StockRow | null>(null)

  const state = useLiveQuery<StockRow[]>({
    cacheKey: queryKey(scope, 'stock'),
    fetcher: () => (locationId ? productsService.getStock(locationId) : Promise.resolve([])),
    enabled: ready
  })

  const { refetch } = state
  useEffect(() => {
    if (refreshKey > 0) void refetch()
  }, [refreshKey, refetch])

  const filtered = useMemo(
    () => filterStock(state.data ?? [], { search, lowOnly }),
    [state.data, search, lowOnly]
  )

  // Back to the first page whenever the filter or location changes.
  const filterKey = `${scope}|${search}|${lowOnly}`
  const [shownFor, setShownFor] = useState(filterKey)
  if (shownFor !== filterKey) {
    setShownFor(filterKey)
    setShown(PAGE)
  }

  return (
    <>
      <TextField
        label={t('searchPlaceholder')}
        value={search}
        onChangeText={setSearch}
        autoCapitalize="none"
        autoCorrect={false}
      />
      <View style={styles.chips}>
        <Chip label={t('lowStockOnly')} selected={lowOnly} onPress={() => setLowOnly((v) => !v)} />
      </View>

      <QueryBoundary state={state} onRetry={() => void state.refetch()}>
        {(rows) =>
          rows.length === 0 ? (
            <EmptyState message={t('stockEmpty')} />
          ) : filtered.length === 0 ? (
            <EmptyState message={t('empty')} />
          ) : (
            <>
              <Card>
                {filtered.slice(0, shown).map((row) => (
                  <Row
                    key={row.id}
                    title={stockRowName(row)}
                    subtitle={[row.categoryName, row.minStock !== null ? `${t('minimum')}: ${format.number(row.minStock, 3)}` : null]
                      .filter(Boolean)
                      .join(' · ')}
                    right={
                      <View style={styles.right}>
                        <Text variant="money">{format.number(row.quantity, 3)}</Text>
                        {isLowStock(row) ? <Badge label={t('lowStockBadge')} tone={stockTone(row)} /> : null}
                      </View>
                    }
                    onPress={() => setSelected(row)}
                  />
                ))}
              </Card>
              {filtered.length > shown ? (
                <Button variant="outline" label={t('common:loadMore')} onPress={() => setShown((n) => n + PAGE)} />
              ) : null}
            </>
          )
        }
      </QueryBoundary>

      <StockSheet
        row={selected}
        locationId={locationId}
        onClose={() => setSelected(null)}
        onAdjusted={() => {
          setSelected(null)
          void refetch()
        }}
      />
    </>
  )
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', gap: theme.space.md },
  right: { alignItems: 'flex-end', gap: theme.space.xs }
})
