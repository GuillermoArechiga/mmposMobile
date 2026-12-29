import { ListSkeleton } from '@/shared/ui/Skeleton'
import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Search } from 'lucide-react-native'
import { useDebouncedValue } from '@/shared/hooks/useDebouncedValue'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { queryKey } from '@/shared/query/queryState'
import { Pager } from '@/shared/ui/Pager'
import type { Column } from '@/shared/ui/DataTable'
import { QueryBoundary } from '@/shared/ui/QueryBoundary'
import { Split } from '@/shared/ui/Split'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { toneColors } from '@/shared/ui/tone'
import { itemService } from '@/features/item/services/itemService'
import { isReady, type ReportFilters } from '../domain/reportFilters'
import { useReportText } from '../hooks/useReportText'
import { reportService, TOP_PRODUCTS_COUNT } from '../services/reportService'
import type { ProductRow } from '../schemas'
import { TopItemsChart } from './ReportCharts'
import { ReportTable } from './ReportTable'

type Scope = { filters: ReportFilters; locationId: string | null; timezone: string }
type Paged = { items: ProductRow[]; total: number; page: number; pages: number }

const profitColor = (row: ProductRow) => toneColors(row.grossProfit >= 0 ? 'success' : 'error').fg

/** Items: every product sold in the period (searchable, paged) beside the top 20 by units. */
export function ItemsTab({ scope }: { scope: Scope }) {
  const { t } = useReportText()
  const format = useFormatters()
  const [search, setSearch] = useState('')
  const debounced = useDebouncedValue(search.trim(), 350)
  const [page, setPage] = useState(1)
  const [searchFor, setSearchFor] = useState(debounced)
  if (searchFor !== debounced) {
    setSearchFor(debounced)
    setPage(1)
  }
  const scopeKey = `${scope.locationId ?? 'all'}`
  const rangeKey = { p: scope.filters.preset, s: scope.filters.startDate, e: scope.filters.endDate }

  const products = useLiveQuery<Paged>({ cacheKey: queryKey(scopeKey, 'reportProducts', { ...rangeKey, debounced, page }), fetcher: () => reportService.products(scope, page, debounced), enabled: isReady(scope.filters) })
  const top = useLiveQuery<Paged>({ cacheKey: queryKey(scopeKey, 'reportTop', rangeKey), fetcher: () => reportService.products(scope, 1, '', TOP_PRODUCTS_COUNT), enabled: isReady(scope.filters) })

  const columns: Column<ProductRow>[] = [
    {
      key: 'name',
      label: t('table.item'),
      width: 150,
      cell: (r) => (
        <View>
          <Text weight="medium" numberOfLines={2}>
            {r.name}
          </Text>
          <Text variant="label" numberOfLines={1}>
            {r.categoryName}
          </Text>
        </View>
      )
    },
    { key: 'quantity', label: t('table.qty'), width: 65, right: true, cell: (r) => format.number(r.quantity) },
    { key: 'averagePrice', label: t('table.avgPrice'), width: 105, right: true, cell: (r) => format.money(r.averagePrice) },
    { key: 'netSales', label: t('table.sales'), width: 100, right: true, cell: (r) => format.money(r.netSales) },
    { key: 'totalCost', label: t('table.cost'), width: 90, right: true, cell: (r) => (r.hasCost ? format.money(r.totalCost) : t('table.notAvailable')) },
    {
      key: 'grossProfit',
      label: t('table.profit'),
      width: 100,
      right: true,
      cell: (r) =>
        r.hasCost ? (
          <View style={styles.right}>
            <Text variant="caption" weight="semibold" style={{ color: profitColor(r) }}>
              {format.money(r.grossProfit)}
            </Text>
            <Text variant="label">{format.percent(r.marginPct)}</Text>
          </View>
        ) : (
          t('table.notAvailable')
        )
    }
  ]

  return (
    <>
      <TextField icon={Search} placeholder={t('sections.searchProducts')} value={search} onChangeText={setSearch} onClear={() => setSearch('')} clearLabel={t('inventory:quickClearSearch')} onScan={(code) => void itemService.nameForCode(code).then(setSearch)} autoCapitalize="none" autoCorrect={false} />
      <Split
        weights={[3, 2]}
        minWidth={960}
        left={
          <QueryBoundary state={products} skeleton={<ListSkeleton rows={8} />} onRetry={() => void products.refetch()}>
            {(data) => (
              <>
                <ReportTable
                  title={t('sections.allProducts')}
                  subtitle={t('sections.productsInRange')}
                  totalCount={data.total}
                  emptyText={debounced ? t('sections.noProductsMatch') : undefined}
                  rows={data.items}
                  rowKey={(r) => (r.variationId ? `${r.itemId}-${r.variationId}` : r.itemId)}
                  columns={columns}
                  card={(r) => ({
                    title: r.name,
                    subtitle: `${r.categoryName} · ${format.number(r.quantity)} ${t('table.qty')} · ${format.money(r.averagePrice)} ${t('table.avgPrice')}`,
                    value: format.money(r.netSales),
                    valueSub: r.hasCost ? undefined : t('table.notAvailable'),
                    extra: r.hasCost ? (
                      <Text variant="caption" tone="muted">
                        {t('table.cost')}: {format.money(r.totalCost)} ·{' '}
                        <Text variant="caption" weight="semibold" style={{ color: profitColor(r) }}>
                          {t('table.profit')}: {format.money(r.grossProfit)} ({format.percent(r.marginPct)})
                        </Text>
                      </Text>
                    ) : null
                  })}
                />
                <Pager
                  page={data.page}
                  pages={data.pages}
                  label={t('pagination.page', { page: data.page, pages: data.pages })}
                  caption={t('pagination.products', { count: data.total })}
                  onSelect={setPage}
                  disabled={products.refreshing}
                />
              </>
            )}
          </QueryBoundary>
        }
        right={<TopItemsChart rows={top.data?.items ?? []} limit={20} subtitle={t('sections.top20Subtitle')} />}
      />
    </>
  )
}

const styles = StyleSheet.create({ right: { alignItems: 'flex-end' } })
