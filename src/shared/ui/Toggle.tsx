import { Switch } from 'react-native'
import { theme } from '../theme/theme'

/** The app's on/off switch, the same everywhere. `label` says to a screen reader what it turns on. */
export function Toggle({ label, value, onChange, disabled }: { label: string; value: boolean; onChange: (value: boolean) => void; disabled?: boolean }) {
  return (
    <Switch
      value={value}
      onValueChange={onChange}
      disabled={disabled}
      accessibilityLabel={label}
      trackColor={{ false: theme.color.neutral, true: theme.color.primary }}
      ios_backgroundColor={theme.color.neutral}
      thumbColor={theme.color.text}
    />
  )
}
