import { StyleSheet, View } from 'react-native'
import { Check, Radar, RefreshCw, Store, UtensilsCrossed, WifiOff, type LucideIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import type { FoundMain } from '@/shared/lan/discovery'
import type { DiscoveryStatus } from '@/shared/lan/useDiscoverMains'
import { theme } from '@/shared/theme/theme'
import { Badge } from '@/shared/ui/Badge'
import { Button } from '@/shared/ui/Button'
import { Card } from '@/shared/ui/Card'
import { Text } from '@/shared/ui/Text'
import { RadarSearch } from './RadarSearch'

/** "192.168.0.232" for http://192.168.0.232:45678 (the default port is not shown). */
export const hostOf = (url: string): string => url.replace(/^https?:\/\//, '').replace(/:45678$/, '')

type Props = {
  status: DiscoveryStatus
  /** A search is running (the first one, or one asked for again). */
  searching: boolean
  found: FoundMain[]
  selectedUrl: string | null
  /** Oldest LAN API version the caller can work with; older mains are shown but cannot be chosen. */
  minApiVersion?: number
  onPick: (url: string) => void
  onRescan: () => void
}

/**
 * Main devices on the Wi-Fi, as the desktop auto-detects them: a pulsing radar while the network is checked, then
 * each device as a card the moment it answers, or a clear reason when nothing is there. Searching again changes
 * nothing but the radar's pulse and the small button's label until there is a new answer.
 */
export function FoundMains({ status, searching, found, selectedUrl, minApiVersion = 1, onPick, onRescan }: Props) {
  const { t } = useTranslation('link')
  const scanning = status === 'scanning'

  if (found.length === 0) {
    const noWifi = status === 'noWifi'
    return (
      <Card>
        <View style={styles.hero}>
          <RadarSearch active={searching} icon={scanning ? Radar : WifiOff} color={scanning ? theme.color.primary : theme.color.warning} />
          <View style={styles.heroText} accessibilityLiveRegion="polite">
            <Text variant="heading" style={styles.center}>
              {scanning ? t('searchingTitle') : noWifi ? t('noWifiTitle') : t('noneFoundTitle')}
            </Text>
            <Text tone="secondary" style={styles.center}>
              {scanning ? t('searchingBody') : noWifi ? t('noWifi') : t('noneFound')}
            </Text>
          </View>
          <View>
            <Button variant="ghost" size="sm" icon={RefreshCw} block={false} label={searching ? t('searching') : t('scanAgain')} onPress={onRescan} disabled={searching} />
          </View>
        </View>
      </Card>
    )
  }

  return (
    <View style={styles.list}>
      <View style={styles.listHead}>
        <View style={styles.dot}>
          <Radar size={14} color={theme.color.primary} />
        </View>
        <Text weight="semibold" style={styles.flex} accessibilityLiveRegion="polite">
          {found.length === 1 ? t('foundOne') : t('foundMany')}
        </Text>
        <Button variant="ghost" size="sm" icon={RefreshCw} block={false} label={searching ? t('stillSearching') : t('scanAgain')} onPress={onRescan} disabled={searching} />
      </View>
      {found.map((main) => (
        <MainCard key={main.deviceId ?? main.url} main={main} selected={main.url === selectedUrl} tooOld={main.apiVersion < minApiVersion} onPick={() => onPick(main.url)} />
      ))}
    </View>
  )
}

function MainCard({ main, selected, tooOld, onPick }: { main: FoundMain; selected: boolean; tooOld: boolean; onPick: () => void }) {
  const { t } = useTranslation('link')
  const restaurant = String(main.posType).toUpperCase() === 'RESTAURANT'
  const Icon: LucideIcon = restaurant ? UtensilsCrossed : Store
  return (
    <Card onPress={tooOld ? undefined : onPick} accessibilityLabel={`${main.name}, ${hostOf(main.url)}`} style={selected ? styles.selected : tooOld ? styles.dim : undefined}>
      <View style={styles.cardRow}>
        <View style={[styles.tile, selected ? styles.tileOn : null]}>
          <Icon size={20} color={selected ? theme.color.on.primary : theme.color.textSecondary} />
        </View>
        <View style={styles.flex}>
          <Text weight="semibold" numberOfLines={1}>
            {main.name}
          </Text>
          <Text variant="caption" tone="muted" numberOfLines={1}>
            {hostOf(main.url)}
          </Text>
          {tooOld ? (
            <Text variant="caption" tone="error">
              {t('needsUpdate')}
            </Text>
          ) : null}
        </View>
        {main.posType ? <Badge label={restaurant ? t('posTypeRestaurant') : t('posTypeRetail')} tone={selected ? 'primary' : 'neutral'} /> : null}
        <View style={[styles.radio, selected ? styles.radioOn : null]}>{selected ? <Check size={14} color={theme.color.on.primary} strokeWidth={3} /> : null}</View>
      </View>
    </Card>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  center: { textAlign: 'center' },
  hero: { alignItems: 'center', gap: theme.space.lg, paddingVertical: theme.space.md },
  heroText: { gap: theme.space.xs, alignItems: 'center' },
  list: { gap: theme.space.sm },
  listHead: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm },
  dot: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.color.primaryTint },
  cardRow: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md },
  tile: { width: 42, height: 42, borderRadius: theme.radius.box, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.color.neutral },
  tileOn: { backgroundColor: theme.color.primary },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: theme.color.textFaint, alignItems: 'center', justifyContent: 'center' },
  radioOn: { borderColor: theme.color.primary, backgroundColor: theme.color.primary },
  selected: { borderColor: theme.color.primary, backgroundColor: theme.color.primaryTint },
  dim: { opacity: 0.6 }
})
