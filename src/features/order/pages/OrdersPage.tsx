import { ListSkeleton } from '@/shared/ui/Skeleton'
import { ClipboardList as ClipboardListIcon, ListFilter as ListFilterIcon, Search as SearchIcon } from 'lucide-react-native'
import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { FEATURES } from '@/shared/config/features'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { queryKey } from '@/shared/query/queryState'
import { theme } from '@/shared/theme/theme'
import { EmptyNote } from '@/shared/ui/EmptyNote'
import { ChoicePicker } from '@/shared/ui/ChoicePicker'
import { Pager } from '@/shared/ui/Pager'
import { QueryBoundary } from '@/shared/ui/QueryBoundary'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { TextLink } from '@/shared/ui/TextLink'
import { toneColors } from '@/shared/ui/tone'
import { deviceService } from '@/features/device/services/deviceService'
import { locationHasRestaurantDevice, type Device } from '@/features/device/schemas'
import { InvoiceSheet } from '@/features/integration/components/InvoiceSheet'
import { invoiceConfigured, isInvoiceable } from '@/features/integration/domain/invoice'
import { integrationService } from '@/features/integration/services/integrationService'
import type { FacturamaConnection } from '@/features/integration/schemas'
import { useLocationStore, useSectionLocation } from '@/features/location/store/useLocationStore'
import { AppScreen } from '@/features/shell/components/AppScreen'
import { CancelOrderSheet } from '../components/CancelOrderSheet'
import { DateFilter } from '../components/DateFilter'
import { OrderCard } from '../components/OrderCard'
import { ShiftDetailSheet } from '../components/ShiftDetailSheet'
import { ShiftGroupHeader } from '../components/ShiftGroupHeader'
import { cancelable, EMPTY_RANGE, filterGroups, STATUSES, statusCounts, type DateRange, type StatusFilter } from '../domain/orderFilters'
import { statusTone } from '../domain/orderStatus'
import { orderService } from '../services/orderService'
import type { Order, OrdersPage as OrdersPageData } from '../schemas'

/** The web's Orders page: orders grouped by shift, filters, expandable lines, cancel, shift detail, pagination. */
export function OrdersPage() {
  const { t } = useTranslation('orders')
  const locationId = useSectionLocation('orders')
  const loaded = useLocationStore((s) => s.loaded)

  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<StatusFilter>('ALL')
  const [range, setRange] = useState<DateRange>(EMPTY_RANGE)
  const [page, setPage] = useState(1)
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set())
  const [cancelTarget, setCancelTarget] = useState<Order | null>(null)
  const [shiftId, setShiftId] = useState<string | null>(null)
  const [invoiceOrderId, setInvoiceOrderId] = useState<string | null>(null)

  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const state = useLiveQuery<OrdersPageData>({
    cacheKey: queryKey(locationId ?? 'all', 'orders', { page, start: range.startDate, end: range.endDate }),
    fetcher: () => orderService.list({ locationId, page, range, timezone }),
    enabled: loaded
  })
  const devices = useLiveQuery<Device[]>({ cacheKey: queryKey('all', 'devices'), fetcher: () => deviceService.list(), enabled: loaded })
  const facturama = useLiveQuery<FacturamaConnection[]>({ cacheKey: queryKey('all', 'facturama'), fetcher: () => integrationService.facturamaConnections(), enabled: loaded && FEATURES.integrations })
  const orderIds = (state.data?.groups ?? []).flatMap((g) => g.orders.map((o) => o.id))
  const invoiced = useLiveQuery<string[]>({
    cacheKey: queryKey(locationId ?? 'all', 'invoicedOrders', { page, start: range.startDate, end: range.endDate, first: orderIds[0] }),
    fetcher: () => integrationService.invoicedOrderIds(orderIds),
    enabled: orderIds.length > 0 && (facturama.data ?? []).length > 0
  })
  const showTable = locationHasRestaurantDevice(devices.data ?? [], locationId)

  const groups = filterGroups(state.data?.groups ?? [], { search, status })
  const counts = statusCounts(state.data?.groups ?? [], search)
  const totalFiltered = groups.reduce((sum, g) => sum + g.visible.length, 0)
  const totalOrders = state.data?.totalOrders ?? 0
  const hasFilters = Boolean(search || status !== 'ALL' || range.startDate)

  const changeRange = (next: DateRange) => {
    setRange(next)
    setPage(1)
  }
  const clearFilters = () => {
    setSearch('')
    setStatus('ALL')
    changeRange(EMPTY_RANGE)
  }
  const toggle = (id: string) =>
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  const subtitle = `${t('subtitle', { count: totalFiltered })}${totalOrders > 0 && totalOrders !== totalFiltered ? ` · ${t('pagination.ofTotal', { total: totalOrders })}` : ''}`

  return (
    <AppScreen location="orders" icon={ClipboardListIcon} hue="violet" title={t('title')} subtitle={subtitle} onRefresh={async () => void (await Promise.all([state.refetch(), invoiced.refetch()]))}>
      <View style={styles.filters}>
        <TextField
          icon={SearchIcon}
          placeholder={t('searchPlaceholder')}
          value={search}
          onChangeText={setSearch}
          onClear={() => setSearch('')}
          clearLabel={t('dateFilter.clear')}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
        />
        <View style={styles.pickers}>
          <View style={styles.half}>
            <DateFilter range={range} onChange={changeRange} />
          </View>
          <View style={styles.half}>
            <ChoicePicker
              icon={ListFilterIcon}
              title={t('col.status')}
              options={STATUSES.map((s) => ({ value: s, label: t(`status.${s}`), count: state.data ? counts[s] : undefined, dot: s === 'ALL' ? undefined : toneColors(statusTone(s)).fg }))}
              value={status}
              onChange={setStatus}
              detail={state.data ? String(counts[status]) : undefined}
            />
          </View>
        </View>
        {hasFilters ? (
          <View style={styles.results}>
            <Text variant="caption" tone="muted">
              {subtitle}
            </Text>
            <TextLink label={t('dateFilter.clear')} onPress={clearFilters} />
          </View>
        ) : null}
      </View>

      <QueryBoundary state={state} skeleton={<ListSkeleton rows={8} />} onRetry={() => void state.refetch()}>
        {(data) => (
          <>
            {groups.length === 0 ? (
              <EmptyNote>{t('noOrders')}</EmptyNote>
            ) : (
              groups.map((group) => (
                <View key={group.shiftId ?? '__none__'} style={styles.group}>
                  <View style={styles.groupHead}>
                    <ShiftGroupHeader group={group} count={group.visible.length} onOpenDetail={() => setShiftId(group.shiftId)} />
                  </View>
                  {group.visible.map((order) => (
                    <OrderCard
                      key={order.id}
                      order={order}
                      expanded={expanded.has(order.id)}
                      onToggle={() => toggle(order.id)}
                      showTable={showTable}
                      canCancel={cancelable(order, group.shift)}
                      onCancel={() => setCancelTarget(order)}
                      invoice={FEATURES.integrations && isInvoiceable(order.status) ? { configured: invoiceConfigured(facturama.data ?? [], order.locationId), invoiced: (invoiced.data ?? []).includes(order.id), onPress: () => setInvoiceOrderId(order.id) } : undefined}
                    />
                  ))}
                </View>
              ))
            )}
            <Pager
              page={data.page}
              pages={data.pages}
              label={t('pagination.page', { page: data.page, pages: data.pages })}
              caption={t('pagination.groups', { count: data.totalGroups })}
              onSelect={setPage}
              disabled={state.refreshing}
            />
          </>
        )}
      </QueryBoundary>

      <CancelOrderSheet
        order={cancelTarget}
        onClose={() => setCancelTarget(null)}
        onCanceled={() => {
          setCancelTarget(null)
          void state.refetch()
        }}
      />
      <ShiftDetailSheet shiftId={shiftId} onClose={() => setShiftId(null)} />
      {FEATURES.integrations ? <InvoiceSheet orderId={invoiceOrderId} onClose={() => setInvoiceOrderId(null)} onInvoiced={() => void invoiced.refetch()} /> : null}
    </AppScreen>
  )
}

const styles = StyleSheet.create({
  filters: { gap: theme.space.md },
  pickers: { flexDirection: 'row', gap: theme.space.sm },
  half: { flex: 1, minWidth: 0 },
  results: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.space.md },
  group: { overflow: 'hidden', borderRadius: theme.radius.card, borderWidth: theme.borderWidth, borderColor: theme.color.border, backgroundColor: theme.color.surface },
  groupHead: { padding: theme.space.lg }
})
