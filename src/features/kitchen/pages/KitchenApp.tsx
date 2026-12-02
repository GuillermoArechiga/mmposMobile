import { useEffect } from 'react'
import { StyleSheet, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useTranslation } from 'react-i18next'
import { userMessageKey } from '@/shared/api/errors'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { useLinkStore } from '@/shared/lan/linkStore'
import { KITCHEN_MIN_API_VERSION } from '@/shared/lan/pairing'
import { queryKey } from '@/shared/query/queryState'
import { theme } from '@/shared/theme/theme'
import { Card } from '@/shared/ui/Card'
import { ContentColumn } from '@/shared/ui/ContentColumn'
import { Screen } from '@/shared/ui/Screen'
import { LoadingState } from '@/shared/ui/StateViews'
import { Text } from '@/shared/ui/Text'
import { DeviceOptions } from '@/features/link/components/DeviceOptions'
import { LinkGate } from '@/features/link/components/LinkGate'
import { MainStatus } from '@/features/link/components/MainStatus'
import { StationPicker } from '../components/StationPicker'
import { resolveStation, stationIdOf } from '../domain/kitchen'
import type { KitchenStation } from '../schemas'
import { kitchenService } from '../services/kitchenService'
import { useKitchenStationStore } from '../store/useKitchenStationStore'
import { KitchenBoard } from './KitchenBoard'

/**
 * The kitchen display mode: a phone or tablet linked to the main with a kitchen PIN shows the kitchen board, live.
 * Nothing is stored on the device but the link, and it can read nothing but the board (the main gives a kitchen
 * device no other access). A retail main has no kitchen, so it says so instead of showing an empty board.
 */
const STATIONS_POLL_MS = 30_000

export function KitchenApp() {
  return (
    <LinkGate minApiVersion={KITCHEN_MIN_API_VERSION} wants="kitchen">
      <KitchenForRestaurants />
    </LinkGate>
  )
}

/**
 * Which station this display shows. A main with no stations is one kitchen (the board straight away); with stations the
 * display picks one (or the whole kitchen) the first time, and again if its station is deleted or from the ⋮ menu.
 */
function KitchenHome() {
  const { t } = useTranslation('kitchen')
  const { t: tLink } = useTranslation('pos')
  const stored = useKitchenStationStore((s) => s.stored)
  const hydrated = useKitchenStationStore((s) => s.hydrated)
  const hydrate = useKitchenStationStore((s) => s.hydrate)
  const choose = useKitchenStationStore((s) => s.choose)
  useEffect(() => {
    if (!hydrated) void hydrate()
  }, [hydrated, hydrate])
  // Stations are re-read now and then: one added or deleted on the main is noticed without restarting.
  const stations = useLiveQuery<KitchenStation[]>({ cacheKey: queryKey('lan', 'kitchenStations'), fetcher: () => kitchenService.stations(), pollMs: STATIONS_POLL_MS })

  if (!hydrated) return <LoadingState />
  if (!stations.data) {
    const { error } = stations
    return <MainStatus title={error ? tLink(userMessageKey(error)) : tLink('gate.connecting')} waiting={!error} unreachable={!error || error.isConnectivity} onRetry={() => void stations.refetch()} />
  }

  const choice = resolveStation(stations.data, stored)
  if (choice.kind === 'choose') {
    return (
      <Screen>
        <StationPicker stations={stations.data} onPick={(value) => void choose(value)} />
      </Screen>
    )
  }
  const name = choice.kind === 'station' ? choice.station.name : choice.kind === 'all' ? t('station.all') : null
  return <KitchenBoard stationId={stationIdOf(choice)} stationName={name} />
}

function KitchenForRestaurants() {
  const { t } = useTranslation('kitchen')
  const posType = useLinkStore((s) => s.posType)
  if (posType?.toUpperCase() !== 'RETAIL') return <KitchenHome />
  return (
    <SafeAreaView style={styles.safe}>
      <ContentColumn max="form">
        <Card>
          <View style={styles.body}>
            <Text variant="heading">{t('retailTitle')}</Text>
            <Text tone="secondary">{t('retailBody')}</Text>
            <DeviceOptions />
          </View>
        </Card>
      </ContentColumn>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1, justifyContent: 'center', padding: theme.gutter, backgroundColor: theme.color.page },
  body: { gap: theme.space.lg, alignItems: 'flex-start' }
})
