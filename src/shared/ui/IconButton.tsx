import { Pressable, StyleSheet } from 'react-native'
import type { LucideIcon } from 'lucide-react-native'
import { theme } from '../theme/theme'
import { toneColors, type Tone } from './tone'

/**
 * A compact square action for list rows (the web's btn-xs btn-square btn-ghost): a tinted 36px tile with the icon,
 * hitSlop keeps the touch target at 44px. `label` is required: an icon alone never explains itself to a screen reader.
 */
export function IconButton({ icon: Icon, label, onPress, tone = 'neutral', disabled }: { icon: LucideIcon; label: string; onPress: () => void; tone?: Tone; disabled?: boolean }) {
  const { fg, bg } = toneColors(tone)
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [styles.tile, { backgroundColor: bg }, pressed && !disabled ? styles.pressed : null, disabled ? styles.disabled : null]}
    >
      <Icon size={16} color={fg} />
    </Pressable>
  )
}

const styles = StyleSheet.create({
  tile: { width: 36, height: 36, borderRadius: theme.radius.field, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.7 },
  disabled: { opacity: theme.opacity.disabled }
})
