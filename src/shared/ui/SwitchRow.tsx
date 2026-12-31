import { StyleSheet, View } from 'react-native'
import { theme } from '../theme/theme'
import { Text } from './Text'
import { Toggle } from './Toggle'

/** A labelled on/off setting (active, track stock...). The state is also said in words by the caller's label. */
export function SwitchRow({
  label,
  hint,
  value,
  onChange,
  disabled
}: {
  label: string
  hint?: string | null
  value: boolean
  onChange: (value: boolean) => void
  disabled?: boolean
}) {
  return (
    <View style={styles.row}>
      <View style={styles.text}>
        <Text weight="medium">{label}</Text>
        {hint ? (
          <Text variant="caption" tone="muted">
            {hint}
          </Text>
        ) : null}
      </View>
      <Toggle label={label} value={value} onChange={onChange} disabled={disabled} />
    </View>
  )
}

const styles = StyleSheet.create({
  row: {
    minHeight: theme.touch.button,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space.md,
    paddingVertical: theme.space.sm
  },
  text: { flex: 1, gap: theme.space.xs }
})
