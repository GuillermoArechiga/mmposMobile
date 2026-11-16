import { useCallback, useState } from 'react'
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
import { SegmentedControl } from '@/shared/ui/SegmentedControl'
import { Text } from '@/shared/ui/Text'
import { ManagerScreen } from '@/features/manager/components/ManagerScreen'
import { useManagerScope } from '@/features/manager/hooks/useManagerScope'
import { DEFAULT_PERIOD, PERIODS, PERIOD_LABEL_KEY, type Period } from '@/features/today/domain/periods'
import { STATUS_FILTERS, matchesFilter, shortOrderId, statusLabelKey, statusTone, type StatusFilter } from '../domain/orderStatus'
import { ordersService } from '../services/ordersService'
import type { Order, OrdersPage as OrdersPageData } from '../schemas'
import { OrderDetailSheet } from '../components/OrderDetailSheet'

/** "Sales": the period's orders, newest first, with a detail sheet per order. */
export function OrdersPage() {
  const { t } = useTranslation()
  const format = useFormatters()
  const [period, setPeriod] = useState<Period>(DEFAULT_PERIOD)
  const [filter, setFilter] = useState<StatusFilter>('all')
  const [selected, setSelected] = useState<Order | null>(null)
  const { locationId, ready, scope } = useManagerScope()

  const state = useLiveQuery<OrdersPageData>({
    cacheKey: queryKey(scope, 'orders', { period }),
    fetcher: () => ordersService.getPage(period, locationId, 1),
    enabled: ready
  })

  const fetchPage = useCallback((page: number) => ordersService.getPage(period, locationId, page), [period, locationId])
  const more = useLoadMore<Order>({
    first: state.data,
    resetKey: `${scope}|${period}`,
    getId: (order) => order.id,
    fetchPage
  })

  const visible = more.items.filter((order) => matchesFilter(order.status, filter))

  return (
    <ManagerScreen title={t('orders:title')} refreshing={state.refreshing} onRefresh={() => void state.refetch()}>
      <SegmentedControl
        options={PERIODS.map((p) => ({ value: p, label: t(PERIOD_LABEL_KEY[p]) }))}
        value={period}
        onChange={setPeriod}
      />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {STATUS_FILTERS.map((f) => (
          <Chip
            key={f}
            label={t(FILTER_LABEL[f])}
            selected={filter === f}
            onPress={() => setFilter(f)}
          />
        ))}
      </ScrollView>

      <QueryBoundary
        state={state}
        onRetry={() => void state.refetch()}
        isEmpty={() => visible.length === 0}
        emptyMessage={t('orders:empty')}
      >
        {(page) => (
          <>
            <Text variant="caption" tone="muted">
              {t('orders:count', { shown: visible.length, total: page.total })}
            </Text>
            <Card>
              {visible.map((order) => (
                <Row
                  key={order.id}
                  title={t('orders:orderNumber', { id: shortOrderId(order.id) })}
                  subtitle={[order.tableName, order.userName, format.dateTime(order.reportedAt ?? order.createdAt)]
                    .filter(Boolean)
                    .join(' · ')}
                  right={
                    <View style={styles.right}>
                      <Text variant="money">{format.money(order.total)}</Text>
                      <Badge
                        label={labelFor(t, order.status)}
                        tone={statusTone(order.status)}
                      />
                    </View>
                  }
                  onPress={() => setSelected(order)}
                />
              ))}
            </Card>
            {more.hasMore ? (
              <Button variant="outline" label={t('common:loadMore')} loading={more.loading} onPress={() => void more.loadMore()} />
            ) : null}
            {more.error ? (
              <Text variant="caption" tone="error">
                {t(userMessageKey(more.error))}
              </Text>
            ) : null}
          </>
        )}
      </QueryBoundary>

      <OrderDetailSheet order={selected} onClose={() => setSelected(null)} />
    </ManagerScreen>
  )
}

const FILTER_LABEL: Record<StatusFilter, string> = {
  all: 'orders:filterAll',
  paid: 'orders:filterPaid',
  canceled: 'orders:filterCanceled',
  open: 'orders:filterOpen'
}

function labelFor(t: (key: string) => string, status: string): string {
  const key = statusLabelKey(status)
  return key ? t(key) : status
}

const styles = StyleSheet.create({
  chips: { gap: theme.space.md, paddingVertical: theme.space.xs },
  right: { alignItems: 'flex-end', gap: theme.space.xs }
})
