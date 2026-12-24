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
import { LegalLinks } from '@/shared/ui/LegalLinks'
import { Screen } from '@/shared/ui/Screen'
import { Text } from '@/shared/ui/Text'
import { LinkedMain } from '@/features/link/components/LinkedMain'
import { AppLanguageSwitcher } from '@/features/shell/components/AppLanguageSwitcher'
import { isModeOffFor, offeredModes, type DeviceMode } from '../domain/modes'
import { useDeviceModeStore } from '../store/useDeviceModeStore'

const ICONS: Record<DeviceMode, LucideIcon> = { manager: BarChart3, main: Store, handheld: ShoppingCart, inventory: PackagePlus, kitchen: ChefHat, display: MonitorSmartphone }
const HUES: Record<DeviceMode, keyof typeof theme.color.hue> = { manager: 'emerald', main: 'indigo', handheld: 'sky', inventory: 'teal', kitchen: 'amber', display: 'violet' }

/** First screen: brand + language, then what this device will be. Built modes come first and read as tappable. */
export function ModePickerPage() {
  const { t } = useTranslation('setup')
  const router = useRouter()
  const setMode = useDeviceModeStore((s) => s.setMode)
  // A phone still linked to a main knows its kind of business, and so which modes it has no use for.
  const status = useLinkStore((s) => s.status)
  const posType = useLinkStore((s) => s.posType)
  const hydrate = useLinkStore((s) => s.hydrate)
  useEffect(() => {
    if (status === 'loading') void hydrate()
  }, [status, hydrate])
  useFollowMain(status === 'linked')
  // Modes the linked main has no use for are left out.
  const modes = status === 'loading' ? [] : offeredModes().filter((mode) => !(status === 'linked' && isModeOffFor(mode.id, posType)))

  // Logo and language stay put; only what is under them scrolls.
  return (
    <Screen
      header={
        <View style={styles.brand}>
          <Brand size="lg" right={<AppLanguageSwitcher />} />
        </View>
      }
    >
      <View style={styles.column}>
        <View style={styles.titles}>
          <Text variant="title">{t('title')}</Text>
          <Text variant="caption" style={styles.subtitle}>
            {t('subtitle')}
          </Text>
        </View>

        {status === 'linked' ? <LinkedMain /> : null}

        {/* Not before the link is read: a mode would show and then vanish. */}
        <View style={styles.list}>
          {modes.map((mode) => {
            const Icon = ICONS[mode.id]
            const hue = theme.color.hue[HUES[mode.id]]
            return (
              <Card
                key={mode.id}
                accessibilityLabel={t(`modes.${mode.id}.title`)}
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
                      {!mode.available ? <Badge label={t('soonBadge')} tone="neutral" /> : null}
                    </View>
                    <Text variant="caption" style={styles.subtitle}>
                      {t(`modes.${mode.id}.description`)}
                    </Text>
                  </View>
                  <ChevronRight size={18} color={theme.color.textFaint} />
                </View>
              </Card>
            )
          })}
        </View>
        <View style={styles.footerBlock}>
          <LegalLinks />
          <Text variant="label" style={styles.footer}>
            mmPOS · mmpos.cc
          </Text>
        </View>
      </View>
    </Screen>
  )
}

const styles = StyleSheet.create({
  brand: { width: '100%', maxWidth: 480, alignSelf: 'center', paddingTop: theme.space.lg },
  column: { width: '100%', maxWidth: 480, alignSelf: 'center', gap: theme.space.x3 },
  titles: { gap: theme.space.sm },
  subtitle: { color: withOpacity(theme.color.text, 0.5) },
  list: { gap: theme.space.md },
  soon: { opacity: 0.7 },
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.space.lg },
  tile: { width: 44, height: 44, borderRadius: theme.radius.box, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: theme.space.xs },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm },
  flex: { flex: 1 },
  footerBlock: { gap: theme.space.sm },
  footer: { textAlign: 'center', color: withOpacity(theme.color.text, 0.25) }
})
