import { useMemo, useState } from 'react'
import { RefreshControl, StyleSheet, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useKeepAwake } from 'expo-keep-awake'
import { ChefHat, Wifi, WifiOff } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { toAppError, userMessageKey } from '@/shared/api/errors'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { useNow } from '@/shared/hooks/useNow'
import { usePullRefresh } from '@/shared/hooks/usePullRefresh'
import { useWindowClass } from '@/shared/layout/useWindowClass'
import { useLinkStore } from '@/shared/lan/linkStore'
import { useMainLive } from '@/shared/lan/useMainLive'
import { queryKey } from '@/shared/query/queryState'
import { theme } from '@/shared/theme/theme'
import { Alert } from '@/shared/ui/Alert'
import { Badge } from '@/shared/ui/Badge'
import { Button } from '@/shared/ui/Button'
import { SegmentedControl } from '@/shared/ui/SegmentedControl'
import { ErrorState, LoadingState } from '@/shared/ui/StateViews'
import { Text } from '@/shared/ui/Text'
import { HomeButton } from '@/features/setup/components/HomeButton'
import { DeviceOptions } from '@/features/link/components/DeviceOptions'
import { KitchenColumn } from '../components/KitchenColumn'
import type { MovedItem } from '../components/KitchenOrderCard'
import { useKitchenStationStore } from '../store/useKitchenStationStore'
import { KITCHEN_COLUMNS, splitBoard, type KitchenColumn as ColumnId, type KitchenStep } from '../domain/kitchen'
import type { KitchenOrder } from '../schemas'
import { kitchenService } from '../services/kitchenService'

/** Re-ask the main this often, in case a live update is missed (the desktop's kitchen display polls every 5 s too). */
const POLL_MS = 5000

/**
 * The kitchen display (the desktop's SecondaryKitchenDisplay on a phone or tablet): the orders to start, being
 * prepared and ready, oldest first, coloured by how long they have waited; one tap takes an order to the next column.
 * It updates the moment the main says something changed (live channel) and every few seconds regardless, and keeps the
 * screen awake.
 */
export function KitchenBoard({ stationId, stationName }: { stationId: string | null; stationName: string | null }) {
  const { t } = useTranslation('kitchen')
  const format = useFormatters()
  const now = useNow(10_000)
  const { windowClass } = useWindowClass()
  const mainName = useLinkStore((s) => s.mainName)
  const [liveDown, setLiveDown] = useState(false)
  const [column, setColumn] = useState<ColumnId>('PENDING')
  const [moving, setMoving] = useState<string | null>(null)
  const [failure, setFailure] = useState<string | null>(null)
  const forgetStation = useKitchenStationStore((s) => s.forget)
  useKeepAwake()

  const board = useLiveQuery<KitchenOrder[]>({ cacheKey: queryKey('lan', 'kitchen', { station: stationId ?? '*' }), fetcher: () => kitchenService.board(stationId), pollMs: POLL_MS })
  useMainLive(() => void board.refetch(), setLiveDown, true, 'kitchen')

  const columns = useMemo(() => splitBoard(board.data ?? []), [board.data])
  const total = KITCHEN_COLUMNS.reduce((sum, id) => sum + columns[id].length, 0)

  async function move(order: KitchenOrder, step: KitchenStep, item?: MovedItem) {
    if (moving) return
    setMoving(order.id)
    setFailure(null)
    try {
      const answer = await kitchenService.move({ orderId: order.id, stationId, step, from: item?.from ?? order.status, ...(item ? { itemId: item.id, quantity: item.quantity } : {}) })
      if (!answer.ok) setFailure(t('gone'))
      await board.refetch()
    } catch (err) {
      setFailure(t(userMessageKey(toAppError(err))))
    } finally {
      setMoving(null)
    }
  }
  const disconnected = liveDown || (board.error !== null && board.data !== null)
  const pull = usePullRefresh(board.refetch)
  const refresh = <RefreshControl refreshing={pull.refreshing} onRefresh={pull.onRefresh} tintColor={theme.color.primary} />

  let body: React.ReactNode
  if (!board.data) {
    body = board.error ? <ErrorState error={board.error} onRetry={() => void board.refetch()} /> : <LoadingState />
  } else if (total === 0) {
    body = (
      <View style={styles.empty}>
        <ChefHat size={56} strokeWidth={1.25} color={theme.color.textFaint} />
        <Text tone="muted">{t('empty')}</Text>
      </View>
    )
  } else if (windowClass === 'compact') {
    // A phone: one column at a time (two side by side would be too narrow to read).
    body = (
      <View style={styles.fill}>
        <SegmentedControl options={KITCHEN_COLUMNS.map((id) => ({ value: id, label: `${t(`tabs.${id}`)} · ${columns[id].length}` }))} value={column} onChange={setColumn} />
        <KitchenColumn id={column} titled={false} orders={columns[column]} now={now} refreshControl={refresh} moving={moving} onMove={(order, step, item) => void move(order, step, item)} />
      </View>
    )
  } else {
    body = (
      <View style={styles.columns}>
        {KITCHEN_COLUMNS.map((id) => (
          <KitchenColumn key={id} id={id} orders={columns[id]} now={now} refreshControl={id === 'PENDING' ? refresh : undefined} moving={moving} onMove={(order, step, item) => void move(order, step, item)} />
        ))}
      </View>
    )
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right', 'bottom']}>
      <View style={styles.bar}>
        <HomeButton compact />
        <View style={styles.tile}>
          <ChefHat size={20} color={theme.color.warning} />
        </View>
        <View style={styles.titles}>
          <View style={styles.titleRow}>
            <Text variant="heading" numberOfLines={1}>
              {t('title')}
            </Text>
            {total > 0 ? <Badge label={String(total)} tone="warning" /> : null}
          </View>
          {stationName ? (
            <Text variant="caption" tone="muted" numberOfLines={1}>
              {t('station.current', { name: stationName })}
            </Text>
          ) : null}
          <View style={styles.status} accessibilityLiveRegion="polite">
            {disconnected ? <WifiOff size={14} color={theme.color.error} /> : <Wifi size={14} color={theme.color.success} />}
            <Text variant="caption" tone={disconnected ? 'error' : 'muted'} numberOfLines={1} style={styles.statusText}>
              {disconnected ? t('offline') : t('live', { main: mainName ?? 'mmPos' })}
            </Text>
          </View>
          {/* How old the board is only matters when it has stopped updating. */}
          {disconnected && board.savedAt ? (
            <Text variant="label" numberOfLines={1}>
              {t('updated', { time: format.time(new Date(board.savedAt).toISOString()) })}
            </Text>
          ) : null}
        </View>
        <DeviceOptions
          extra={
            stationName
              ? (close) => (
                  <Button
                    variant="outline"
                    label={t('station.change')}
                    onPress={() => {
                      close()
                      void forgetStation()
                    }}
                  />
                )
              : undefined
          }
        />
      </View>
      <View style={styles.body}>
        {failure ? <Alert message={failure} /> : null}
        {body}
      </View>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.color.page },
  fill: { flex: 1 },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space.md,
    paddingHorizontal: theme.gutter,
    paddingVertical: theme.space.sm,
    backgroundColor: theme.color.surface,
    borderBottomWidth: theme.borderWidth,
    borderBottomColor: theme.color.border
  },
  titles: { flex: 1, minWidth: 0 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm },
  tile: { width: 36, height: 36, borderRadius: theme.radius.box, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.color.warningTint },
  status: { flexDirection: 'row', alignItems: 'center', gap: theme.space.xs },
  statusText: { flexShrink: 1 },
  body: { flex: 1, padding: theme.gutter },
  columns: { flex: 1, flexDirection: 'row', gap: theme.space.lg },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: theme.space.md }
})
