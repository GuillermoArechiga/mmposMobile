import { StyleSheet, View } from 'react-native'
import { MonitorSmartphone, ReceiptText, type LucideIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { theme } from '@/shared/theme/theme'
import { Text } from '@/shared/ui/Text'
import { NavCard } from '@/shared/ui/NavCard'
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
      {OPTIONS.map(({ kind, icon, hue }) => (
        <NavCard key={kind} icon={icon} color={theme.color.hue[hue]} title={t(`picker.${kind}.title`)} description={t(`picker.${kind}.description`)} onPress={() => void setKind(kind)} />
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  column: { gap: theme.space.lg },
  titles: { gap: theme.space.xs }
})
