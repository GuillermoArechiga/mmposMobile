import { StyleSheet, View } from 'react-native'
import { useRouter } from 'expo-router'
import Constants from 'expo-constants'
import { MapPin, Monitor, ShieldCheck, TriangleAlert, UtensilsCrossed, type LucideIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { useNow } from '@/shared/hooks/useNow'
import { useWindowClass } from '@/shared/layout/useWindowClass'
import { useStaffSession } from '@/shared/lan/staffSession'
import { queryKey } from '@/shared/query/queryState'
import { withOpacity } from '@/shared/theme/color'
import { theme } from '@/shared/theme/theme'
import { GradientFill } from '@/shared/ui/GradientFill'
import { ResponsiveGrid } from '@/shared/ui/ResponsiveGrid'
import { Text } from '@/shared/ui/Text'
import { posService } from '@/features/pos/services/posService'
import { usePosSession } from '@/features/pos/store/usePosSession'
import type { Shift } from '@/features/pos/schemas'
import { AppScreen } from '@/features/shell/components/AppScreen'
import { ModuleCard } from '../components/ModuleCard'
import { PosCard, ShiftBar, ShiftCard } from '../components/HomeShiftCards'
import { greetingFor, licenceDaysLeft } from '../domain/homeShift'
import { isSimpleRole, mainCardsFor } from '../domain/mainMenu'
import { useMain } from '../hooks/useMain'
import { useMainDataStore } from '../store/useMainDataStore'

const CLOCK_MS = 15_000

/** The main's first page (the desktop's Dashboard): whose till this is, the shift, and a card for every section. */
export function HomePage() {
  const { t } = useTranslation('mainAdmin')
  const router = useRouter()
  const claimed = useMain()
  const staff = useStaffSession((s) => s.user)
  const liveTick = usePosSession((s) => s.liveTick)
  const now = useNow(CLOCK_MS)
  const shift = useLiveQuery<Shift | null>({
    cacheKey: queryKey('main', 'homeShift', { liveTick }),
    fetcher: async () => (await posService.activeShift(claimed.locationId)) ?? null
  })
  const cards = mainCardsFor(staff)
  const sells = cards.some((card) => card.screen === 'sell')
  const simple = isSimpleRole(cards)
  const modules = cards.filter((card) => card.screen !== 'sell' && !(simple && card.screen === 'shift'))
  const state = {
    ready: shift.status !== 'loading' || Boolean(shift.data),
    shift: shift.data ?? null,
    now
  }

  return (
    <AppScreen withLocation={false} onRefresh={() => shift.refetch()}>
      <Banner now={now} />
      {simple ? (
        <ResponsiveGrid minItem={300} max={2} gap={theme.space.xl}>
          <PosCard {...state} />
          <ShiftCard {...state} />
        </ResponsiveGrid>
      ) : null}
      {sells && !simple ? <ShiftBar {...state} /> : null}
      {modules.length ? (
        <View style={styles.modules}>
          <Text variant="label" weight="bold" style={styles.modulesTitle}>
            {t('home.modules').toUpperCase()}
          </Text>
          <ResponsiveGrid minItem={280} max={3} gap={theme.space.lg}>
            {modules.map((card) => (
              <ModuleCard key={card.id} card={card} onPress={() => router.navigate(card.route as never)} />
            ))}
          </ResponsiveGrid>
        </View>
      ) : null}
      {cards.length === 0 ? (
        <Text tone="muted" style={styles.nothing}>
          {t('home.nothingAllowed')}
        </Text>
      ) : null}
      <Text variant="label" style={styles.version}>
        {`mmPOS v${Constants.expoConfig?.version ?? ''}`}
      </Text>
    </AppScreen>
  )
}

/** Who this till belongs to, its licence, and the time. */
function Banner({ now }: { now: number }) {
  const { t } = useTranslation('mainAdmin')
  const format = useFormatters()
  const { isCompact } = useWindowClass()
  const claimed = useMain()
  const staff = useStaffSession((s) => s.user)
  const data = useMainDataStore((s) => s.data)
  const restaurant = claimed.posType === 'RESTAURANT'
  const KindIcon = restaurant ? UtensilsCrossed : Monitor
  const licence = data?.subscription ?? null
  const daysLeft = licenceDaysLeft(licence?.expiresAt, now)
  const greeting = t(`home.${greetingFor(new Date(now).getHours())}`)
  return (
    <View style={[styles.banner, isCompact ? styles.bannerCompact : null]}>
      <View style={isCompact ? styles.about : [styles.about, styles.fill]}>
        <View style={styles.identity}>
          <View style={styles.bannerIcon}>
            <GradientFill {...theme.color.module.pos} />
            <KindIcon size={30} color={theme.color.on.primary} />
          </View>
          <View style={styles.names}>
            <Text weight="medium" tone="subtle" numberOfLines={1}>
              {staff?.name ? `${greeting}, ${staff.name}` : greeting}
            </Text>
            <Text variant="display" numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.7}>
              {data?.businessName ?? claimed.locationName}
            </Text>
          </View>
        </View>
        <View style={styles.chips}>
          <InfoChip icon={MapPin} text={claimed.locationName} />
          <InfoChip icon={KindIcon} text={t(restaurant ? 'device.restaurant' : 'device.retail')} />
          {licence ? (
            <InfoChip
              icon={daysLeft === null ? ShieldCheck : TriangleAlert}
              color={daysLeft === null ? theme.color.success : theme.color.warning}
              text={
                daysLeft !== null
                  ? t('home.licenseSoon', { count: daysLeft })
                  : licence.expiresAt
                    ? `${t('home.licenseActive')} · ${t('home.licenseExpires')} ${format.date(licence.expiresAt)}`
                    : t('home.licenseActive')
              }
            />
          ) : null}
        </View>
      </View>
      <View style={isCompact ? null : styles.clock}>
        <Text style={[styles.time, isCompact ? styles.timeCompact : null]}>{format.time(now)}</Text>
        <Text variant="caption" weight="medium" tone="subtle" style={styles.date}>
          {format.longDate(now)}
        </Text>
      </View>
    </View>
  )
}

function InfoChip({ icon: Icon, text, color }: { icon: LucideIcon; text: string; color?: string }) {
  const ink = color ?? theme.color.textSecondary
  return (
    <View
      style={[
        styles.chip,
        color
          ? {
              borderColor: withOpacity(color, 0.3),
              backgroundColor: withOpacity(color, 0.1)
            }
          : null
      ]}
    >
      <Icon size={13} color={ink} />
      <Text variant="label" weight="semibold" numberOfLines={2} style={[styles.chipText, { color: ink }]}>
        {text}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1, minWidth: 0 },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space.xl,
    padding: theme.space.x3,
    borderRadius: theme.radius.hero,
    borderWidth: theme.borderWidth,
    borderColor: theme.color.border,
    backgroundColor: theme.color.surface
  },
  bannerCompact: {
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: theme.space.lg,
    padding: theme.space.xl
  },
  about: { gap: theme.space.lg },
  identity: { flexDirection: 'row', alignItems: 'center', gap: theme.space.lg },
  bannerIcon: {
    width: 64,
    height: 64,
    borderRadius: 16,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center'
  },
  names: { flex: 1, minWidth: 0, gap: theme.space.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.space.sm },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space.sm,
    maxWidth: '100%',
    paddingHorizontal: theme.space.md,
    paddingVertical: theme.space.xs,
    borderRadius: theme.radius.pill,
    borderWidth: theme.borderWidth,
    borderColor: theme.color.border,
    backgroundColor: withOpacity(theme.color.page, 0.7)
  },
  chipText: { flexShrink: 1 },
  // Beside the names on a tablet, as on the desktop; under everything on a phone.
  clock: { alignItems: 'flex-end' },
  time: {
    fontFamily: theme.font.display,
    fontSize: 48,
    lineHeight: 54,
    letterSpacing: -1,
    fontVariant: ['tabular-nums']
  },
  timeCompact: { fontSize: 36, lineHeight: 42 },
  date: { textTransform: 'capitalize' },
  modules: { gap: theme.space.md },
  modulesTitle: { letterSpacing: 1.8, color: theme.color.textFaint },
  nothing: {
    textAlign: 'center',
    padding: theme.space.x3,
    borderRadius: theme.radius.hero,
    borderWidth: theme.borderWidth,
    borderColor: theme.color.border,
    backgroundColor: theme.color.surface
  },
  version: { textAlign: 'center', color: theme.color.textFaint }
})
