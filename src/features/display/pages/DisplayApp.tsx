import { useEffect, useState, type ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useKeepAwake } from 'expo-keep-awake'
import { WifiOff } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { useNow } from '@/shared/hooks/useNow'
import { useMainLive } from '@/shared/lan/useMainLive'
import { DISPLAY_MIN_API_VERSION } from '@/shared/lan/pairing'
import { queryKey } from '@/shared/query/queryState'
import { theme } from '@/shared/theme/theme'
import { Button } from '@/shared/ui/Button'
import { ContentColumn } from '@/shared/ui/ContentColumn'
import { Screen } from '@/shared/ui/Screen'
import { ErrorState, LoadingState } from '@/shared/ui/StateViews'
import { Text } from '@/shared/ui/Text'
import { useLanguageStore } from '@/i18n/languageStore'
import { DeviceOptions } from '@/features/link/components/DeviceOptions'
import { LinkGate } from '@/features/link/components/LinkGate'
import type { PosState } from '@/features/pos/schemas'
import { posService } from '@/features/pos/services/posService'
import { CustomerScreen } from '../components/CustomerScreen'
import { DisplayKindPicker } from '../components/DisplayKindPicker'
import { SummaryScreen } from '../components/SummaryScreen'
import type { CustomerSnapshot } from '../schemas'
import { displayService } from '../services/displayService'
import { useDisplayKindStore } from '../store/useDisplayKindStore'

/**
 * The secondary display mode: a phone or tablet linked to the main with a display PIN shows either the customer's own
 * screen (their bill, what they pay, the change) or the POS summary for the staff, live, with the screen kept awake.
 * Read-only: the main gives a display device no other access. What it shows is chosen once and can be changed from ⋮.
 */
export function DisplayApp() {
  return (
    <LinkGate minApiVersion={DISPLAY_MIN_API_VERSION} wants="display">
      <DisplayHome />
    </LinkGate>
  )
}

function DisplayHome() {
  const kind = useDisplayKindStore((s) => s.kind)
  const hydrated = useDisplayKindStore((s) => s.hydrated)
  const hydrate = useDisplayKindStore((s) => s.hydrate)
  useEffect(() => {
    if (!hydrated) void hydrate()
  }, [hydrated, hydrate])

  if (!hydrated) return <LoadingState />
  if (!kind) {
    return (
      <Screen>
        <DisplayKindPicker />
      </Screen>
    )
  }
  return kind === 'customer' ? <LiveCustomer /> : <LiveSummary />
}

/** The screen itself, edge to edge, with only a quiet ⋮ in the corner (the customer should not see a toolbar). */
function Frame({ children, offline }: { children: ReactNode; offline: boolean }) {
  const { t } = useTranslation('display')
  const clearKind = useDisplayKindStore((s) => s.clearKind)
  useKeepAwake()
  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right', 'bottom']}>
      {children}
      {offline ? (
        <View style={styles.offline} pointerEvents="none" accessibilityLiveRegion="polite">
          <WifiOff size={14} color={theme.color.warning} />
          <Text variant="caption" style={styles.offlineText}>
            {t('offline')}
          </Text>
        </View>
      ) : null}
      <View style={styles.options}>
        <DeviceOptions
          extra={(close) => (
            <Button
              variant="outline"
              label={t('changeScreen')}
              onPress={() => {
                close()
                void clearKind()
              }}
            />
          )}
        />
      </View>
    </SafeAreaView>
  )
}

const CUSTOMER_POLL_MS = 3000
const SUMMARY_POLL_MS = 8000

function LiveCustomer() {
  // The device's own language is only the fallback: the customer reads the language of the till.
  const appLang = useLanguageStore((s) => (s.language === 'en' ? 'en' : 'es'))
  const [liveDown, setLiveDown] = useState(false)
  const query = useLiveQuery<CustomerSnapshot | null>({ cacheKey: queryKey('lan', 'customer'), fetcher: () => displayService.customer(), pollMs: CUSTOMER_POLL_MS })
  useMainLive(() => void query.refetch(), setLiveDown, true, 'customer')
  const offline = liveDown || (query.error !== null && query.status === 'ready')

  // Nothing read yet: the welcome screen would be a lie if the main is unreachable.
  if (query.status === 'loading') return <LoadingState />
  if (query.status === 'error') return <ErrorState error={query.error!} onRetry={() => void query.refetch()} />
  return (
    <Frame offline={offline}>
      <CustomerScreen snapshot={query.data} appLang={appLang} />
    </Frame>
  )
}

function LiveSummary() {
  const now = useNow(10_000)
  const [liveDown, setLiveDown] = useState(false)
  const query = useLiveQuery<PosState>({ cacheKey: queryKey('lan', 'posState', { display: true }), fetcher: () => posService.state(), pollMs: SUMMARY_POLL_MS })
  useMainLive(() => void query.refetch(), setLiveDown, true, 'pos')
  const offline = liveDown || (query.error !== null && query.data !== null)

  if (!query.data) return query.error ? <ErrorState error={query.error} onRetry={() => void query.refetch()} /> : <LoadingState />
  return (
    <Frame offline={offline}>
      <ContentColumn max="pos" style={styles.fill}>
        <SummaryScreen state={query.data} now={now} refreshing={query.refreshing} onRefresh={() => void query.refetch()} />
      </ContentColumn>
    </Frame>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.color.page },
  fill: { flex: 1 },
  options: { position: 'absolute', top: theme.space.sm, right: theme.space.sm, opacity: 0.45 },
  offline: {
    position: 'absolute',
    left: theme.space.lg,
    bottom: theme.space.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space.xs,
    paddingHorizontal: theme.space.md,
    paddingVertical: theme.space.xs,
    borderRadius: theme.radius.pill,
    backgroundColor: theme.color.surface,
    borderWidth: theme.borderWidth,
    borderColor: theme.color.border
  },
  offlineText: { color: theme.color.warning }
})
