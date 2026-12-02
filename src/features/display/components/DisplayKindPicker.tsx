import { Pressable, StyleSheet, View } from 'react-native'
import { ChevronRight, MonitorSmartphone, ReceiptText, type LucideIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { withOpacity } from '@/shared/theme/color'
import { theme } from '@/shared/theme/theme'
import { Card } from '@/shared/ui/Card'
import { Text } from '@/shared/ui/Text'
import { useDisplayKindStore, type DisplayKind } from '../store/useDisplayKindStore'

const OPTIONS: { kind: DisplayKind; icon: LucideIcon; hue: keyof typeof theme.color.hue }[] = [
  { kind: 'customer', icon: ReceiptText, hue: 'emerald' },
  { kind: 'summary', icon: MonitorSmartphone, hue: 'violet' }
]

/** First time a linked device is a secondary display: what should this screen show? (changeable from the ⋮ menu) */
export function DisplayKindPicker() {
  const { t } = useTranslation('display')
  const setKind = useDisplayKindStore((s) => s.setKind)
  return (
    <View style={styles.column}>
      <View style={styles.titles}>
        <Text variant="title">{t('picker.title')}</Text>
        <Text variant="caption" tone="muted">
          {t('picker.hint')}
        </Text>
      </View>
      {OPTIONS.map(({ kind, icon: Icon, hue }) => {
        const color = theme.color.hue[hue]
        return (
          <Pressable key={kind} onPress={() => void setKind(kind)} accessibilityRole="button" accessibilityLabel={t(`picker.${kind}.title`)} style={({ pressed }) => (pressed ? styles.pressed : null)}>
            <Card>
              <View style={styles.row}>
                <View style={[styles.tile, { backgroundColor: withOpacity(color, 0.15) }]}>
                  <Icon size={24} color={color} />
                </View>
                <View style={styles.flex}>
                  <Text variant="heading">{t(`picker.${kind}.title`)}</Text>
                  <Text variant="caption" tone="secondary">
                    {t(`picker.${kind}.description`)}
                  </Text>
                </View>
                <ChevronRight size={18} color={theme.color.textMuted} />
              </View>
            </Card>
          </Pressable>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  column: { gap: theme.space.lg },
  titles: { gap: theme.space.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.space.lg },
  flex: { flex: 1, gap: theme.space.xs },
  tile: { width: 52, height: 52, borderRadius: theme.radius.box, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.8 }
})
