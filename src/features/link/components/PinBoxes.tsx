import { useRef, useState } from 'react'
import { Pressable, StyleSheet, TextInput, View, type TextInputInstance } from 'react-native'
import { theme } from '@/shared/theme/theme'
import { Text } from '@/shared/ui/Text'
import { sanitizePin } from '../domain/linkForm'

const LENGTH = 6

/**
 * The 6-digit linking PIN as separate boxes (one digit each, the next one highlighted). A real, invisible number
 * input sits on top, so the number pad, paste and autofill all work; the boxes only show what it holds.
 */
export function PinBoxes({ value, onChange, label, error, disabled }: { value: string; onChange: (pin: string) => void; label: string; error?: string | null; disabled?: boolean }) {
  const input = useRef<TextInputInstance>(null)
  const [focused, setFocused] = useState(false)
  const next = Math.min(value.length, LENGTH - 1)
  return (
    <View style={styles.wrap}>
      <Pressable onPress={() => input.current?.focus()} accessible={false} style={disabled ? styles.disabled : null}>
        <View style={styles.row} pointerEvents="none">
          {Array.from({ length: LENGTH }, (_, i) => (
            <View key={i} style={[styles.box, focused && i === next ? styles.active : null, value[i] ? styles.filled : null, error ? styles.invalid : null]}>
              <Text variant="title">{value[i] ?? ''}</Text>
            </View>
          ))}
        </View>
        <TextInput
          ref={input}
          value={value}
          onChangeText={(text) => onChange(sanitizePin(text))}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          keyboardType="number-pad"
          maxLength={LENGTH}
          caretHidden
          editable={!disabled}
          textContentType="oneTimeCode"
          autoComplete="one-time-code"
          accessibilityLabel={label}
          style={styles.input}
        />
      </Pressable>
      {error ? (
        <Text variant="caption" tone="error">
          {error}
        </Text>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { gap: theme.space.sm },
  disabled: { opacity: theme.opacity.disabled },
  row: { flexDirection: 'row', gap: theme.space.sm },
  box: { flex: 1, height: 58, alignItems: 'center', justifyContent: 'center', borderRadius: theme.radius.box, borderWidth: theme.borderWidth, borderColor: theme.color.border, backgroundColor: theme.color.surface },
  active: { borderColor: theme.color.primary, borderWidth: 2 },
  filled: { backgroundColor: theme.color.primaryTint, borderColor: theme.color.primary },
  invalid: { borderColor: theme.color.error },
  // Invisible but still hit-testable (iOS ignores views that are fully transparent).
  input: { ...StyleSheet.absoluteFill, opacity: 0.01 }
})
