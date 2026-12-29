import { StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { theme } from '@/shared/theme/theme'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { toneColors } from '@/shared/ui/tone'
import { formatDelta } from '../domain/stock'
import type { WeightUnit } from '../domain/weightUnits'
import { UnitToggle } from './UnitToggle'

type Props = {
  label: string
  value: string
  onChange: (text: string) => void
  /** Weighed items can be typed in g or kg. */
  weight: boolean
  unit: WeightUnit
  onUnitChange: (unit: WeightUnit) => void
  placeholder?: string
  error?: string | null
  /** Change this would cause, shown as "+2 will be added to stock". */
  delta?: number | null
  loading?: boolean
}

/** A stock quantity input: decimal keypad, g/kg toggle for weighed items, and the resulting change in words. */
export function QuantityField({ label, value, onChange, weight, unit, onUnitChange, placeholder, error, delta, loading }: Props) {
  const { t } = useTranslation('inventory')
  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <View style={styles.fill}>
          <TextField label={label} value={value} onChangeText={onChange} keyboardType="decimal-pad" placeholder={placeholder} error={weight ? null : error} editable={!loading} />
        </View>
        {weight ? <UnitToggle unit={unit} onChange={onUnitChange} /> : null}
      </View>
      {weight && error ? (
        <Text variant="caption" tone="error">
          {error}
        </Text>
      ) : null}
      {loading ? (
        <Text variant="caption" tone="muted">
          {t('panelLoading')}
        </Text>
      ) : delta !== null && delta !== undefined && delta !== 0 ? (
        <Text variant="caption" style={{ color: toneColors(delta > 0 ? 'success' : 'error').fg }}>
          {formatDelta(delta, weight, unit)} {delta > 0 ? t('deltaWillAdd') : t('deltaWillRemove')}
        </Text>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { gap: theme.space.sm },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: theme.space.sm },
  fill: { flex: 1 }
})
