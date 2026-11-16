import { useCallback, useEffect, useState } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { userMessageKey } from '@/shared/api/errors'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { useLoadMore } from '@/shared/hooks/useLoadMore'
import { queryKey } from '@/shared/query/queryState'
import { theme } from '@/shared/theme/theme'
import { Badge } from '@/shared/ui/Badge'
import { Button } from '@/shared/ui/Button'
import { Card } from '@/shared/ui/Card'
import { Chip } from '@/shared/ui/Chip'
import { QueryBoundary } from '@/shared/ui/QueryBoundary'
import { Row } from '@/shared/ui/Row'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { ProductFormSheet } from './ProductFormSheet'
import { useManagerScope } from '@/features/manager/hooks/useManagerScope'
import { productsService, type ProductStatus } from '../services/productsService'
import type { Product, ProductsPage } from '../schemas'

const SEARCH_DEBOUNCE_MS = 350
const STATUSES: readonly ProductStatus[] = ['active', 'off', 'all']

/** Catalog list: search + Active/Off filter, price and cost at a glance. Read-only on mobile. */
export function CatalogList({ refreshKey }: { refreshKey: number }) {
  const { t } = useTranslation('products')
  const format = useFormatters()
  const { locationId, ready, scope } = useManagerScope()
  const [search, setSearch] = useState('')
  const [debounced, setDebounced] = useState('')
  const [status, setStatus] = useState<ProductStatus>('active')
  const [target, setTarget] = useState<Product | 'new' | null>(null)

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(search.trim()), SEARCH_DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [search])

  const state = useLiveQuery<ProductsPage>({
    cacheKey: queryKey(scope, 'catalog', { search: debounced, status }),
    fetcher: () => productsService.getPage({ search: debounced, status, locationId }),
    enabled: ready
  })

  // Pull-to-refresh from the parent re-asks the main.
  const { refetch } = state
  useEffect(() => {
    if (refreshKey > 0) void refetch()
  }, [refreshKey, refetch])

  const fetchPage = useCallback(
    (page: number) => productsService.getPage({ search: debounced, status, locationId, page }),
    [debounced, status, locationId]
  )
  const more = useLoadMore<Product>({
    first: state.data,
    resetKey: `${scope}|${debounced}|${status}`,
    getId: (p) => p.id,
    fetchPage
  })

  const subtitle = (product: Product): string => {
    const parts: string[] = []
    if (product.categoryName) parts.push(product.categoryName)
    if (product.variations.length > 0) parts.push(t('variations', { count: product.variations.length }))
    if (!product.trackInventory) parts.push(t('noStock'))
    return parts.join(' · ')
  }

  const counts = state.data?.counts
  const statusLabel: Record<ProductStatus, string> = {
    active: `${t('statusActive')}${counts ? ` (${counts.active})` : ''}`,
    off: `${t('statusOff')}${counts ? ` (${counts.off})` : ''}`,
    all: t('statusAll')
  }

  return (
    <>
      <Button label={t('newProduct')} onPress={() => setTarget('new')} />
      <TextField
        label={t('searchPlaceholder')}
        value={search}
        onChangeText={setSearch}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
      />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {STATUSES.map((s) => (
          <Chip key={s} label={statusLabel[s]} selected={status === s} onPress={() => setStatus(s)} />
        ))}
      </ScrollView>

      <QueryBoundary
        state={state}
        onRetry={() => void state.refetch()}
        isEmpty={() => more.items.length === 0}
        emptyMessage={t('empty')}
      >
        {() => (
          <>
            <Card>
              {more.items.map((product) => (
                <Row
                  key={product.id}
                  title={product.name}
                  subtitle={subtitle(product)}
                  right={
                    <View style={styles.right}>
                      <Text variant="money">
                        {format.money(product.price)}
                        {product.soldByWeight ? ` ${t('perKg')}` : ''}
                      </Text>
                      {!product.isActive ? <Badge label={t('statusOff')} tone="neutral" /> : null}
                    </View>
                  }
                  onPress={() => setTarget(product)}
                />
              ))}
            </Card>
            {more.hasMore ? (
              <Button
                variant="outline"
                label={t('common:loadMore')}
                loading={more.loading}
                onPress={() => void more.loadMore()}
              />
            ) : null}
            {more.error ? (
              <Text variant="caption" tone="error">
                {t(userMessageKey(more.error))}
              </Text>
            ) : null}
          </>
        )}
      </QueryBoundary>
      <ProductFormSheet
        target={target}
        onClose={() => setTarget(null)}
        onSaved={() => {
          setTarget(null)
          void state.refetch()
        }}
      />
    </>
  )
}

const styles = StyleSheet.create({
  chips: { gap: theme.space.md, paddingVertical: theme.space.xs },
  right: { alignItems: 'flex-end', gap: theme.space.xs }
})
