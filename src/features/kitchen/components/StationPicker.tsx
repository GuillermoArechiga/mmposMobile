import { StyleSheet, View } from 'react-native'
import { ChefHat, Layers } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { theme } from '@/shared/theme/theme'
import { Text } from '@/shared/ui/Text'
import { NavCard } from '@/shared/ui/NavCard'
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
        <NavCard key={station.id} icon={ChefHat} color={theme.color.warning} title={station.name} onPress={() => onPick(station.id)} />
      ))}
      <NavCard icon={Layers} color={theme.color.info} title={t('station.all')} description={t('station.allHint')} onPress={() => onPick(ALL_STATIONS)} />
    </View>
  )
}

const styles = StyleSheet.create({
  column: { gap: theme.space.lg },
  titles: { gap: theme.space.xs }
})
