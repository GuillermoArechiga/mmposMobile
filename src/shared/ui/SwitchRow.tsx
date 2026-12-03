import { StyleSheet, Switch, View } from 'react-native'
import { theme } from '../theme/theme'
import { Text } from './Text'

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
      <Switch
        value={value}
        onValueChange={onChange}
        disabled={disabled}
        accessibilityLabel={label}
        trackColor={{ false: theme.color.neutral, true: theme.color.primary }}
        thumbColor={theme.color.on.primary}
      />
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
