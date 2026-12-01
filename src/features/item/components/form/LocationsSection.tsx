import { Pressable, StyleSheet, View } from 'react-native'
import { Check, MapPin } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { theme } from '@/shared/theme/theme'
import { Text } from '@/shared/ui/Text'
import { toggleLocation } from '../../domain/itemForm'
import { FormSection } from './FormSection'

/** The web's Sucursales card: one check chip per active location; none checked = sold everywhere. */
export function LocationsSection({ locations, value, onChange }: { locations: { id: string; name: string }[]; value: string[]; onChange: (ids: string[]) => void }) {
  const { t } = useTranslation('items')
  return (
    <FormSection icon={MapPin} title={t('sectionLocations')} right={value.length > 0 ? <Text variant="caption" tone="primary" weight="semibold">{value.length}</Text> : null} footnote={locations.length > 0 ? t('locationsHint') : t('locationsEmptyHint')}>
      {locations.length > 0 ? (
        <View style={styles.wrap}>
          {locations.map((l) => {
            const on = value.includes(l.id)
            return (
              <Pressable
                key={l.id}
                onPress={() => onChange(toggleLocation(value, l.id))}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                accessibilityLabel={l.name}
                style={({ pressed }) => [styles.chip, on ? styles.chipOn : null, pressed ? styles.pressed : null]}
              >
                <View style={[styles.box, on ? styles.boxOn : null]}>{on ? <Check size={13} color={theme.color.on.primary} strokeWidth={3} /> : null}</View>
                <Text weight={on ? 'semibold' : 'regular'}>{l.name}</Text>
              </Pressable>
            )
          })}
        </View>
      ) : null}
    </FormSection>
  )
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.space.sm },
  chip: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm, minHeight: theme.touch.minTarget, paddingHorizontal: theme.space.md, borderRadius: theme.radius.box, borderWidth: theme.borderWidth, borderColor: theme.color.border },
  chipOn: { borderColor: theme.color.primary, backgroundColor: theme.color.primaryTint },
  pressed: { opacity: 0.7 },
  box: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: theme.color.textFaint, alignItems: 'center', justifyContent: 'center' },
  boxOn: { borderColor: theme.color.primary, backgroundColor: theme.color.primary }
})
