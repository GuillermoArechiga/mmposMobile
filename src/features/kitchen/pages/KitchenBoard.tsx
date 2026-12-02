import { useMemo, useState } from 'react'
import { RefreshControl, StyleSheet, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useKeepAwake } from 'expo-keep-awake'
import { ChefHat, Wifi, WifiOff } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { useNow } from '@/shared/hooks/useNow'
import { usePullRefresh } from '@/shared/hooks/usePullRefresh'
import { useWindowClass } from '@/shared/layout/useWindowClass'
import { useLinkStore } from '@/shared/lan/linkStore'
import { useMainLive } from '@/shared/lan/useMainLive'
import { queryKey } from '@/shared/query/queryState'
import { theme } from '@/shared/theme/theme'
import { Badge } from '@/shared/ui/Badge'
import { Button } from '@/shared/ui/Button'
import { SegmentedControl } from '@/shared/ui/SegmentedControl'
import { ErrorState, LoadingState } from '@/shared/ui/StateViews'
import { Text } from '@/shared/ui/Text'
import { DeviceOptions } from '@/features/link/components/DeviceOptions'
import { KitchenColumn } from '../components/KitchenColumn'
import { TakeOrderSheet, type TakeMode } from '../components/TakeOrderSheet'
import { useKitchenStationStore } from '../store/useKitchenStationStore'
import { splitBoard, type KitchenColumn as ColumnId } from '../domain/kitchen'
import type { KitchenOrder } from '../schemas'
import { kitchenService } from '../services/kitchenService'

/** Re-ask the main this often, in case a live update is missed (the desktop's kitchen display polls every 5 s too). */
const POLL_MS = 5000

/**
 * The kitchen display (the desktop's SecondaryKitchenDisplay on a phone or tablet): the orders being prepared in two
 * columns, oldest first, coloured by how long they have waited. It updates the moment the main says something changed
 * (live channel) and every few seconds regardless, and keeps the screen awake. Read-only: it cannot change an order.
 */
export function KitchenBoard({ stationId, stationName }: { stationId: string | null; stationName: string | null }) {
  const { t } = useTranslation('kitchen')
  const format = useFormatters()
  const now = useNow(10_000)
  const { windowClass } = useWindowClass()
  const mainName = useLinkStore((s) => s.mainName)
  const [liveDown, setLiveDown] = useState(false)
  const [column, setColumn] = useState<ColumnId>('PENDING')
  // The order someone is taking (or letting go of) right now, behind the PIN pad.
  const [taking, setTaking] = useState<{ order: KitchenOrder; mode: TakeMode } | null>(null)
  const forgetStation = useKitchenStationStore((s) => s.forget)
  const take = (order: KitchenOrder) => setTaking({ order, mode: 'assign' })
  const release = (order: KitchenOrder) => setTaking({ order, mode: 'release' })
  useKeepAwake()

  const board = useLiveQuery<KitchenOrder[]>({ cacheKey: queryKey('lan', 'kitchen', { station: stationId ?? '*' }), fetcher: () => kitchenService.board(stationId), pollMs: POLL_MS })
  useMainLive(() => void board.refetch(), setLiveDown, true, 'kitchen')

  const { pending, inProgress } = useMemo(() => splitBoard(board.data ?? []), [board.data])
  const total = pending.length + inProgress.length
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
        <SegmentedControl
          options={[
            { value: 'PENDING', label: `${t('columns.PENDING')} · ${pending.length}` },
            { value: 'IN_PROGRESS', label: `${t('columns.IN_PROGRESS')} · ${inProgress.length}` }
          ]}
          value={column}
          onChange={setColumn}
        />
        <KitchenColumn id={column} titled={false} orders={column === 'PENDING' ? pending : inProgress} now={now} refreshControl={refresh} onTake={take} onRelease={release} />
      </View>
    )
  } else {
    body = (
      <View style={styles.columns}>
        <KitchenColumn id="PENDING" orders={pending} now={now} refreshControl={refresh} onTake={take} onRelease={release} />
        <KitchenColumn id="IN_PROGRESS" orders={inProgress} now={now} onTake={take} onRelease={release} />
      </View>
    )
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right', 'bottom']}>
      <View style={styles.bar}>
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
      <View style={styles.body}>{body}</View>
      <TakeOrderSheet
        order={taking?.order ?? null}
        mode={taking?.mode ?? 'assign'}
        stationId={stationId}
        onClose={() => setTaking(null)}
        onDone={(moved) => {
          // On a phone, follow the order to the column it went to.
          if (moved) setColumn(taking?.mode === 'release' ? 'PENDING' : 'IN_PROGRESS')
          setTaking(null)
          void board.refetch()
        }}
      />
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
