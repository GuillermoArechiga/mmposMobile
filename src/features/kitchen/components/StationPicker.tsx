import { Pressable, StyleSheet, View } from 'react-native'
import { ChefHat, ChevronRight, Layers, type LucideIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { withOpacity } from '@/shared/theme/color'
import { theme } from '@/shared/theme/theme'
import { Card } from '@/shared/ui/Card'
import { Text } from '@/shared/ui/Text'
import { ALL_STATIONS } from '../domain/kitchen'
import type { KitchenStation } from '../schemas'

/** The main has stations and this display has not chosen one: which does it show (or the whole kitchen)? */
export function StationPicker({ stations, onPick }: { stations: KitchenStation[]; onPick: (value: string) => void }) {
  const { t } = useTranslation('kitchen')
  return (
    <View style={styles.column}>
      <View style={styles.titles}>
        <Text variant="title">{t('station.title')}</Text>
        <Text variant="caption" tone="muted">
          {t('station.hint')}
        </Text>
      </View>
      {stations.map((station) => (
        <Option key={station.id} icon={ChefHat} color={theme.color.warning} title={station.name} onPress={() => onPick(station.id)} />
      ))}
      <Option icon={Layers} color={theme.color.info} title={t('station.all')} description={t('station.allHint')} onPress={() => onPick(ALL_STATIONS)} />
    </View>
  )
}

function Option({ icon: Icon, color, title, description, onPress }: { icon: LucideIcon; color: string; title: string; description?: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={title} style={({ pressed }) => (pressed ? styles.pressed : null)}>
      <Card>
        <View style={styles.row}>
          <View style={[styles.tile, { backgroundColor: withOpacity(color, 0.15) }]}>
            <Icon size={24} color={color} />
          </View>
          <View style={styles.flex}>
            <Text variant="heading">{title}</Text>
            {description ? (
              <Text variant="caption" tone="secondary">
                {description}
              </Text>
            ) : null}
          </View>
          <ChevronRight size={18} color={theme.color.textMuted} />
        </View>
      </Card>
    </Pressable>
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
