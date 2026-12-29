import { Pressable, StyleSheet, View } from 'react-native'
import { theme } from '@/shared/theme/theme'
import { Text } from '@/shared/ui/Text'
import type { WeightUnit } from '../domain/weightUnits'

/** The desktop's small g / kg switch, beside a weighed quantity. */
export function UnitToggle({ unit, onChange }: { unit: WeightUnit; onChange: (unit: WeightUnit) => void }) {
  return (
    <View style={styles.join} accessibilityRole="radiogroup">
      {(['g', 'kg'] as const).map((value) => {
        const chosen = value === unit
        return (
          <Pressable key={value} onPress={() => onChange(value)} accessibilityRole="radio" accessibilityState={{ checked: chosen }} accessibilityLabel={value} style={[styles.unit, chosen ? styles.chosen : null]}>
            <Text variant="caption" weight="semibold" tone={chosen ? 'onPrimary' : 'secondary'}>
              {value}
            </Text>
          </Pressable>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  join: { flexDirection: 'row', borderRadius: theme.radius.field, borderWidth: theme.borderWidth, borderColor: theme.color.border, overflow: 'hidden' },
  unit: { width: theme.touch.minTarget, minHeight: theme.touch.minTarget, alignItems: 'center', justifyContent: 'center' },
  chosen: { backgroundColor: theme.color.primary }
})
