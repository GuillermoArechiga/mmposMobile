import { ListSkeleton } from '@/shared/ui/Skeleton'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useDebouncedValue } from '@/shared/hooks/useDebouncedValue'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { queryKey } from '@/shared/query/queryState'
import { Pager } from '@/shared/ui/Pager'
import { DataList } from '@/shared/ui/DataList'
import { QueryBoundary } from '@/shared/ui/QueryBoundary'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { toneColors } from '@/shared/ui/tone'
import { itemService } from '@/features/item/services/itemService'
import { isReady, type ReportFilters } from '../domain/reportFilters'
import { reportService, TOP_PRODUCTS_COUNT } from '../services/reportService'
import type { ProductRow } from '../schemas'
import { TopItemsChart } from './ReportCharts'

type Scope = { filters: ReportFilters; locationId: string | null; timezone: string }
type Paged = { items: ProductRow[]; total: number; page: number; pages: number }

/** Items: every product sold in the period (searchable, paged) beside the top 20 by units. */
export function ItemsTab({ scope }: { scope: Scope }) {
  const { t } = useTranslation('report')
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

  return (
    <>
      <TextField label={t('sections.searchProducts')} value={search} onChangeText={setSearch} onScan={(code) => void itemService.nameForCode(code).then(setSearch)} autoCapitalize="none" autoCorrect={false} />
      <QueryBoundary state={products} skeleton={<ListSkeleton rows={8} />} onRetry={() => void products.refetch()}>
        {(data) => (
          <>
            <DataList
              title={t('sections.allProducts')}
              subtitle={t('sections.productsInRange')}
              totalCount={data.total}
              emptyText={debounced ? t('sections.noProductsMatch') : undefined}
              rows={data.items.map((r) => ({
                key: r.variationId ? `${r.itemId}-${r.variationId}` : r.itemId,
                title: r.name,
                subtitle: `${r.categoryName} · ${format.number(r.quantity)} ${t('table.qty')} · ${format.money(r.averagePrice)} ${t('table.avgPrice')}`,
                value: format.money(r.netSales),
                valueSub: r.hasCost ? undefined : t('table.notAvailable'),
                extra: r.hasCost ? (
                  <Text variant="caption" tone="muted">
                    {t('table.cost')}: {format.money(r.totalCost)} ·{' '}
                    <Text variant="caption" weight="semibold" style={{ color: toneColors(r.grossProfit >= 0 ? 'success' : 'error').fg }}>
                      {t('table.profit')}: {format.money(r.grossProfit)} ({format.percent(r.marginPct)})
                    </Text>
                  </Text>
                ) : null
              }))}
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
      <TopItemsChart rows={top.data?.items ?? []} limit={20} subtitle={t('sections.top20Subtitle')} />
    </>
  )
}
