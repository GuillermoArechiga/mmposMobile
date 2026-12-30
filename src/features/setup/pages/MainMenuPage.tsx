import { useEffect } from 'react'
import { StyleSheet, View } from 'react-native'
import { useRouter } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { BarChart3, ChefHat, ChevronRight, MonitorSmartphone, PackagePlus, ShoppingCart, Store, type LucideIcon } from 'lucide-react-native'
import { useLinkStore } from '@/shared/lan/linkStore'
import { useFollowMain } from '@/shared/lan/useFollowMain'
import { withOpacity } from '@/shared/theme/color'
import { theme } from '@/shared/theme/theme'
import { Badge } from '@/shared/ui/Badge'
import { Brand } from '@/shared/ui/Brand'
import { Card } from '@/shared/ui/Card'
import { LegalFooter } from '@/shared/ui/LegalFooter'
import { Screen } from '@/shared/ui/Screen'
import { Text } from '@/shared/ui/Text'
import { useAuthStore } from '@/features/auth/store/useAuthStore'
import { AppLanguageSwitcher } from '@/features/shell/components/AppLanguageSwitcher'
import { HomeStatus } from '../components/HomeStatus'
import { menuGroups, type DeviceMode, type ModeDefinition } from '../domain/modes'
import { useDeviceModeStore } from '../store/useDeviceModeStore'

const ICONS: Record<DeviceMode, LucideIcon> = { manager: BarChart3, main: Store, handheld: ShoppingCart, inventory: PackagePlus, kitchen: ChefHat, display: MonitorSmartphone }
const HUES: Record<DeviceMode, keyof typeof theme.color.hue> = { manager: 'emerald', main: 'indigo', handheld: 'sky', inventory: 'teal', kitchen: 'amber', display: 'violet' }

/**
 * The app's home: what this device can be used for, split by what each use needs (an account, or the main device next to
 * it), under what it already has. The first time it asks what the device will be.
 */
export function MainMenuPage() {
  const { t } = useTranslation('setup')
  const lastMode = useDeviceModeStore((s) => s.lastMode)
  const status = useLinkStore((s) => s.status)
  const posType = useLinkStore((s) => s.posType)
  const hydrate = useLinkStore((s) => s.hydrate)
  const signedIn = useAuthStore((s) => s.status === 'signedIn' || s.status === 'unreachable')
  useEffect(() => {
    if (status === 'loading') void hydrate()
  }, [status, hydrate])
  const linked = status === 'linked'
  // Its kind of business, which decides the uses offered, can change while this is open.
  useFollowMain(linked)

  const firstTime = !lastMode && !linked && !signedIn
  // Not before the link is read: a use would show and then vanish.
  const groups = status === 'loading' ? [] : menuGroups({ linked, signedIn, posType })

  // Logo and language stay put; only what is under them scrolls.
  return (
    <Screen
      header={
        <View style={styles.brand}>
          <Brand size="lg" right={<AppLanguageSwitcher />} />
        </View>
      }
      footer={<LegalFooter />}
    >
      <View style={styles.column}>
        <View style={styles.titles}>
          <Text variant="title">{t(firstTime ? 'title' : 'nav:mainMenu')}</Text>
          <Text variant="caption" style={styles.subtitle}>
            {t(firstTime ? 'subtitle' : 'menuSubtitle')}
          </Text>
        </View>

        <HomeStatus />

        {groups.map((group) => (
          <View key={group.needs} style={styles.group}>
            <View>
              <Text variant="caption" weight="semibold" tone="secondary">
                {t(`groups.${group.needs}`)}
              </Text>
              {group.needs === 'main' ? (
                <Text variant="caption" style={styles.subtitle}>
                  {t(group.ready ? 'groups.mainReady' : 'groups.mainToLink')}
                </Text>
              ) : null}
            </View>
            {group.modes.map((mode) => (
              <ModeCard key={mode.id} mode={mode} last={mode.id === lastMode} brief={group.ready} />
            ))}
          </View>
        ))}
      </View>
    </Screen>
  )
}

/** `brief`: this device already has what the mode needs, so its name is enough. */
function ModeCard({ mode, last, brief }: { mode: ModeDefinition; last: boolean; brief: boolean }) {
  const { t } = useTranslation('setup')
  const router = useRouter()
  const setMode = useDeviceModeStore((s) => s.setMode)
  const Icon = ICONS[mode.id]
  const hue = theme.color.hue[HUES[mode.id]]
  return (
    <Card
      accessibilityLabel={[t(`modes.${mode.id}.title`), last && t('lastUsed')].filter(Boolean).join(', ')}
      onPress={() => {
        void setMode(mode.id)
        router.replace(mode.route)
      }}
      style={mode.available ? undefined : styles.soon}
    >
      <View style={styles.row}>
        <View style={[styles.tile, { backgroundColor: withOpacity(hue, 0.1) }]}>
          <Icon size={20} color={hue} />
        </View>
        <View style={styles.text}>
          <View style={styles.titleRow}>
            <Text weight="semibold" style={styles.flex}>
              {t(`modes.${mode.id}.title`)}
            </Text>
            {!mode.available ? <Badge label={t('soonBadge')} tone="neutral" /> : last ? <Badge label={t('lastUsed')} tone="primary" /> : null}
          </View>
          {brief ? null : (
            <Text variant="caption" style={styles.subtitle}>
              {t(`modes.${mode.id}.description`)}
            </Text>
          )}
        </View>
        <ChevronRight size={18} color={theme.color.textFaint} />
      </View>
    </Card>
  )
}

const styles = StyleSheet.create({
  brand: { width: '100%', maxWidth: 480, alignSelf: 'center', paddingTop: theme.space.lg },
  column: { width: '100%', maxWidth: 480, alignSelf: 'center', gap: theme.space.xl },
  titles: { gap: theme.space.sm },
  subtitle: { color: withOpacity(theme.color.text, 0.5) },
  group: { gap: theme.space.md },
  soon: { opacity: 0.7 },
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.space.lg },
  tile: { width: 44, height: 44, borderRadius: theme.radius.box, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: theme.space.xs },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm },
  flex: { flex: 1 }
})
