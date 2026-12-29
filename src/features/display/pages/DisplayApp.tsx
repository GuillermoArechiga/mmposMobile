import { useEffect, useState, type ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useKeepAwake } from 'expo-keep-awake'
import { WifiOff } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { userMessageKey, type AppError } from '@/shared/api/errors'
import { useFormatSettings } from '@/shared/format/formatSettings'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { useNow } from '@/shared/hooks/useNow'
import { useMainLive } from '@/shared/lan/useMainLive'
import { DISPLAY_MIN_API_VERSION } from '@/shared/lan/pairing'
import { queryKey } from '@/shared/query/queryState'
import { theme } from '@/shared/theme/theme'
import { Button } from '@/shared/ui/Button'
import { ContentColumn } from '@/shared/ui/ContentColumn'
import { Screen } from '@/shared/ui/Screen'
import { LoadingState } from '@/shared/ui/StateViews'
import { Text } from '@/shared/ui/Text'
import { useLanguageStore } from '@/i18n/languageStore'
import { useLinkStore } from '@/shared/lan/linkStore'
import { DeviceOptions } from '@/features/link/components/DeviceOptions'
import { LinkGate } from '@/features/link/components/LinkGate'
import { MainStatus } from '@/features/link/components/MainStatus'
import { ModeOff } from '@/features/link/components/ModeOff'
import { isModeOffFor } from '@/features/setup/domain/modes'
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
 * A restaurant main does not use it (D28), so it says so instead.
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
  const posType = useLinkStore((s) => s.posType)
  const { t } = useTranslation('display')

  if (isModeOffFor('display', posType)) return <ModeOff title={t('restaurantTitle')} body={t('restaurantBody')} />
  if (!hydrated) return <LoadingState />
  if (!kind) {
    return (
      <Screen>
        {/* The ⋮ menu: a device whose main is not there must be able to leave before choosing. */}
        <View style={styles.pickerBar}>
          <DeviceOptions />
        </View>
        <DisplayKindPicker />
      </Screen>
    )
  }
  return kind === 'customer' ? <LiveCustomer /> : <LiveSummary />
}

/**
 * The screen itself, kept inside the safe area, with its ⋮ menu: quiet in the corner of the customer's screen (they
 * should not see a toolbar), or in a title bar when a `title` is given (the staff's summary).
 */
function Frame({ children, offline, title }: { children: ReactNode; offline: boolean; title?: string }) {
  const { t } = useTranslation('display')
  useKeepAwake()
  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right', 'bottom']}>
      {/* Floating things are placed inside this view: positioned straight in the safe area view, they ignore its
          insets and end up under the status bar. */}
      <View style={styles.fill}>
        {title ? (
          <View style={styles.bar}>
            <Text variant="heading" style={styles.fill} numberOfLines={1}>
              {title}
            </Text>
            <DisplayOptions />
          </View>
        ) : null}
        {children}
        {offline ? (
          <View style={styles.offline} pointerEvents="none" accessibilityLiveRegion="polite">
            <WifiOff size={14} color={theme.color.warning} />
            <Text variant="caption" style={styles.offlineText}>
              {t('offline')}
            </Text>
          </View>
        ) : null}
        {title ? null : (
          <View style={styles.options}>
            <DisplayOptions />
          </View>
        )}
      </View>
    </SafeAreaView>
  )
}

/** The ⋮ menu of a secondary display: the common entries plus "change screen". */
function DisplayOptions() {
  const { t } = useTranslation('display')
  const clearKind = useDisplayKindStore((s) => s.clearKind)
  return (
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
  )
}

/** Nothing read from the main yet: connecting, or why not, always with a way out. */
function Connecting({ error, onRetry }: { error: AppError | null; onRetry: () => void }) {
  const { t } = useTranslation('pos')
  return (
    <MainStatus
      title={error ? t(userMessageKey(error)) : t('gate.connecting')}
      waiting={!error}
      unreachable={!error || error.isConnectivity}
      onRetry={onRetry}
      options={<DisplayOptions />}
    />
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
  if (query.status !== 'ready') return <Connecting error={query.error} onRetry={() => void query.refetch()} />
  return (
    <Frame offline={offline}>
      <CustomerScreen snapshot={query.data} appLang={appLang} />
    </Frame>
  )
}

function LiveSummary() {
  const { t } = useTranslation('display')
  const now = useNow(10_000)
  const [liveDown, setLiveDown] = useState(false)
  const query = useLiveQuery<PosState>({ cacheKey: queryKey('lan', 'posState', { display: true }), fetcher: () => posService.state(), pollMs: SUMMARY_POLL_MS })
  useMainLive(() => void query.refetch(), setLiveDown, true, 'pos')
  const offline = liveDown || (query.error !== null && query.data !== null)
  // Money in the main's currency (a display never loads the business any other way).
  const currency = query.data?.currency
  useEffect(() => {
    if (currency) useFormatSettings.getState().setCurrency(currency)
  }, [currency])

  if (!query.data) return <Connecting error={query.error} onRetry={() => void query.refetch()} />
  return (
    <Frame offline={offline} title={t('summary.title')}>
      <ContentColumn max="pos" style={styles.fill}>
        <SummaryScreen state={query.data} now={now} onRefresh={query.refetch} />
      </ContentColumn>
    </Frame>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.color.page },
  fill: { flex: 1 },
  pickerBar: { alignItems: 'flex-end' },
  bar: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md, paddingHorizontal: theme.gutter, paddingTop: theme.space.sm },
  // Level with the customer screen's business name (its header leaves room for it).
  options: { position: 'absolute', top: theme.space.xl, right: theme.space.lg, opacity: 0.7 },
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
