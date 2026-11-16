import { useState } from 'react'
import { Pressable, StyleSheet, TextInput, View, type TextInputProps } from 'react-native'
import { Eye, EyeOff } from 'lucide-react-native'
import { theme } from '../theme/theme'
import { Text } from './Text'

type Props = Omit<TextInputProps, 'style'> & {
  label?: string
  error?: string | null
  /** Show/hide toggle for passwords and PINs. */
  secret?: boolean
}

/** Labelled text input in the design system (flat, bordered, 48px tall). */
export function TextField({ label, error, secret, ...input }: Props) {
  const [hidden, setHidden] = useState(Boolean(secret))
  return (
    <View style={styles.wrap}>
      {label ? <Text variant="label">{label}</Text> : null}
      <View style={[styles.box, error ? { borderColor: theme.color.error } : null]}>
        <TextInput
          {...input}
          secureTextEntry={secret ? hidden : input.secureTextEntry}
          placeholderTextColor={theme.color.textFaint}
          selectionColor={theme.color.primary}
          style={styles.input}
          accessibilityLabel={label}
        />
        {secret ? (
          <Pressable onPress={() => setHidden((h) => !h)} hitSlop={8} accessibilityRole="button">
            {hidden ? (
              <Eye size={18} color={theme.color.textMuted} />
            ) : (
              <EyeOff size={18} color={theme.color.textMuted} />
            )}
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <Text variant="caption" tone="error">
          {error}
        </Text>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { gap: theme.space.xs },
  box: {
    minHeight: theme.touch.button,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space.sm,
    paddingHorizontal: theme.space.lg,
    borderRadius: theme.radius.field,
    borderWidth: theme.borderWidth,
    borderColor: theme.color.neutral,
    backgroundColor: theme.color.surface
  },
  input: {
    flex: 1,
    color: theme.color.text,
    fontFamily: theme.font.regular,
    fontSize: theme.fontSize.base,
    paddingVertical: theme.space.md
  }
})
