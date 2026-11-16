import { StyleSheet, View } from 'react-native'
import { useRouter } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { BarChart3, ChefHat, ChevronRight, MonitorSmartphone, ShoppingCart, type LucideIcon } from 'lucide-react-native'
import { withOpacity } from '@/shared/theme/color'
import { theme } from '@/shared/theme/theme'
import { Badge } from '@/shared/ui/Badge'
import { Brand } from '@/shared/ui/Brand'
import { Card } from '@/shared/ui/Card'
import { Screen } from '@/shared/ui/Screen'
import { Text } from '@/shared/ui/Text'
import { AppLanguageSwitcher } from '@/features/shell/components/AppLanguageSwitcher'
import { MODE_DEFINITIONS, type DeviceMode } from '../domain/modes'
import { useDeviceModeStore } from '../store/useDeviceModeStore'

const ICONS: Record<DeviceMode, LucideIcon> = { manager: BarChart3, handheld: ShoppingCart, kitchen: ChefHat, display: MonitorSmartphone }
const HUES: Record<DeviceMode, keyof typeof theme.color.hue> = { manager: 'emerald', handheld: 'sky', kitchen: 'amber', display: 'violet' }

/** First screen: brand + language, then what this device will be. Built modes come first and read as tappable. */
export function ModePickerPage() {
  const { t } = useTranslation('setup')
  const router = useRouter()
  const setMode = useDeviceModeStore((s) => s.setMode)

  return (
    <Screen>
      <View style={styles.column}>
        <Brand size="lg" right={<AppLanguageSwitcher />} />
        <View style={styles.titles}>
          <Text variant="title">{t('title')}</Text>
          <Text variant="caption" style={styles.subtitle}>
            {t('subtitle')}
          </Text>
        </View>

        <View style={styles.list}>
          {MODE_DEFINITIONS.map((mode) => {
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
        <Text variant="label" style={styles.footer}>
          mmPOS · novacoders.cc
        </Text>
      </View>
    </Screen>
  )
}

const styles = StyleSheet.create({
  column: { width: '100%', maxWidth: 480, alignSelf: 'center', gap: theme.space.x3, paddingTop: theme.space.lg },
  titles: { gap: theme.space.sm },
  subtitle: { color: withOpacity(theme.color.text, 0.5) },
  list: { gap: theme.space.md },
  soon: { opacity: 0.7 },
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.space.lg },
  tile: { width: 44, height: 44, borderRadius: theme.radius.box, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: theme.space.xs },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm },
  flex: { flex: 1 },
  footer: { textAlign: 'center', color: withOpacity(theme.color.text, 0.25) }
})
