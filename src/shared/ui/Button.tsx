import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native'
import type { LucideIcon } from 'lucide-react-native'
import { withOpacity } from '../theme/color'
import { theme } from '../theme/theme'
import { Text } from './Text'

type Variant = 'primary' | 'outline' | 'ghost' | 'danger' | 'dangerSoft'
type Size = 'md' | 'sm'

type Props = {
  label: string
  onPress: () => void
  variant?: Variant
  size?: Size
  disabled?: boolean
  loading?: boolean
  /** Leading / trailing icons (the web's "+ Add", "Sign in →"). */
  icon?: LucideIcon
  iconRight?: LucideIcon
  /** Stretch to the parent's width (default) or hug the content (header actions). */
  block?: boolean
}

/**
 * The web's buttons: 44px (sm: 32px), field radius, semibold label, optional icons. At most one `primary` per
 * screen (design guidelines); `dangerSoft` is the tinted error button (logout, delete in menus).
 */
export function Button({ label, onPress, variant = 'primary', size = 'md', disabled, loading, icon: Icon, iconRight: IconRight, block = true }: Props) {
  const inactive = disabled || loading
  const palette = PALETTE[variant]
  const iconSize = size === 'sm' ? 14 : 16
  return (
    <Pressable
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: inactive, busy: loading }}
      style={({ pressed }) => [
        styles.base,
        size === 'sm' ? styles.sm : styles.md,
        block ? null : styles.hug,
        { backgroundColor: palette.background, borderColor: palette.border },
        pressed && !inactive ? { opacity: 0.85 } : null,
        inactive ? { opacity: theme.opacity.disabled } : null
      ]}
    >
      {loading ? (
        <ActivityIndicator color={palette.text} />
      ) : (
        <View style={styles.content}>
          {Icon ? <Icon size={iconSize} color={palette.text} /> : null}
          <Text variant={size === 'sm' ? 'caption' : 'body'} weight="semibold" style={{ color: palette.text }} numberOfLines={1}>
            {label}
          </Text>
          {IconRight ? <IconRight size={iconSize} color={palette.text} /> : null}
        </View>
      )}
    </Pressable>
  )
}

const PALETTE: Record<Variant, { background: string; border: string; text: string }> = {
  primary: { background: theme.color.primary, border: theme.color.primary, text: theme.color.on.primary },
  outline: { background: 'transparent', border: withOpacity(theme.color.text, 0.2), text: theme.color.text },
  ghost: { background: 'transparent', border: 'transparent', text: theme.color.textSecondary },
  danger: { background: theme.color.error, border: theme.color.error, text: theme.color.on.error },
  dangerSoft: { background: theme.color.errorTint, border: withOpacity(theme.color.error, 0.2), text: theme.color.error }
}

const styles = StyleSheet.create({
  base: { borderRadius: theme.radius.field, borderWidth: theme.borderWidth, alignItems: 'center', justifyContent: 'center' },
  md: { minHeight: theme.touch.minTarget, paddingHorizontal: theme.space.xl },
  sm: { minHeight: 32, paddingHorizontal: theme.space.md },
  hug: { alignSelf: 'flex-start' },
  content: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm }
})
