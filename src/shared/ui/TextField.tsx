import { useRef, useState, type ComponentRef, type ReactNode } from 'react'
import { Pressable, StyleSheet, TextInput, View, type TextInputProps } from 'react-native'
import { Eye, EyeOff, X, type LucideIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { withOpacity } from '../theme/color'
import { theme } from '../theme/theme'
import { BarcodeScanButton } from './BarcodeScanButton'
import { Text } from './Text'

type Props = Omit<TextInputProps, 'style'> & {
  label?: string
  /** Right side of the label row (e.g. "Forgot your password?"). */
  labelAside?: ReactNode
  error?: string | null
  /** Muted help under the field (hidden while an error shows). */
  hint?: string | null
  /** Leading icon inside the field (the web's IconInput). */
  icon?: LucideIcon
  /** Before what is typed: the currency's symbol. */
  prefix?: string
  /** An amount that is the point of the screen. */
  big?: boolean
  /** Show/hide toggle for passwords and PINs. */
  secret?: boolean
  /** A clear (×) button while there is text (search bars). */
  onClear?: () => void
  clearLabel?: string
  /** A camera button inside the field that scans a barcode into it (barcode fields, product searches). */
  onScan?: (code: string) => void
  /** Where a barcode reader types: after its Enter the field keeps the cursor, and the next code replaces this one. */
  forReader?: boolean
}

/**
 * The web's form field: label row (with an optional aside), a 44px bordered input with an optional leading icon,
 * a primary border + soft ring on focus, and the error below in words.
 */
export function TextField({ label, labelAside, error, hint, icon: Icon, prefix, big, secret, onClear, clearLabel, onScan, forReader, onFocus, onBlur, onSubmitEditing, ...input }: Props) {
  const { t } = useTranslation('common')
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null)
  const [hidden, setHidden] = useState(Boolean(secret))
  const [focused, setFocused] = useState(false)
  return (
    <View style={styles.wrap}>
      {label || labelAside ? (
        <View style={styles.labelRow}>
          {label ? (
            <Text variant="caption" weight="medium" style={styles.label}>
              {label}
            </Text>
          ) : (
            <View />
          )}
          {labelAside}
        </View>
      ) : null}
      <View style={[styles.box, focused ? styles.focused : null, error ? styles.invalid : null, input.editable === false ? styles.disabled : null]}>
        {Icon ? <Icon size={16} color={theme.color.textFaint} /> : null}
        {prefix ? (
          <Text tone="muted" style={big ? styles.bigPrefix : null}>
            {prefix}
          </Text>
        ) : null}
        <TextInput
          submitBehavior={forReader ? 'submit' : undefined}
          {...input}
          ref={inputRef}
          onSubmitEditing={(e) => {
            if (forReader) inputRef.current?.setSelection(0, e.nativeEvent.text.length)
            onSubmitEditing?.(e)
          }}
          onFocus={(e) => {
            setFocused(true)
            onFocus?.(e)
          }}
          onBlur={(e) => {
            setFocused(false)
            onBlur?.(e)
          }}
          secureTextEntry={secret ? hidden : input.secureTextEntry}
          placeholderTextColor={withOpacity(theme.color.text, 0.3)}
          selectionColor={theme.color.primary}
          style={[styles.input, big ? styles.big : null]}
          accessibilityLabel={input.accessibilityLabel ?? label ?? input.placeholder}
        />
        {onClear && input.value ? (
          <Pressable onPress={onClear} hitSlop={10} accessibilityRole="button" accessibilityLabel={clearLabel} style={styles.clear}>
            <X size={14} color={theme.color.textSecondary} />
          </Pressable>
        ) : null}
        {onScan ? <BarcodeScanButton variant="inline" onScan={onScan} /> : null}
        {secret ? (
          <Pressable onPress={() => setHidden((h) => !h)} hitSlop={8} accessibilityRole="button" accessibilityLabel={t(hidden ? 'auth:showPassword' : 'auth:hidePassword')}>
            {hidden ? <Eye size={16} color={theme.color.textFaint} /> : <EyeOff size={16} color={theme.color.textFaint} />}
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <Text variant="caption" tone="error">
          {error}
        </Text>
      ) : hint ? (
        <Text variant="caption" tone="muted">
          {hint}
        </Text>
      ) : null}
    </View>
  )
}

export const fieldStyles = StyleSheet.create({
  box: {
    minHeight: theme.touch.minTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space.md,
    paddingHorizontal: theme.space.md,
    borderRadius: theme.radius.field,
    borderWidth: theme.borderWidth,
    borderColor: withOpacity(theme.color.text, 0.15),
    backgroundColor: theme.color.surface
  },
  // Focus only changes a value (the border colour), never which style props exist: adding props (e.g. a shadow) on
  // focus makes the new architecture re-create the native view under the finger, which blurs the input and closes
  // the keyboard as it opens.
  focused: { borderColor: theme.color.primary }
})

const styles = StyleSheet.create({
  wrap: { gap: theme.space.sm },
  labelRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: theme.space.md },
  label: { color: withOpacity(theme.color.text, 0.8) },
  box: fieldStyles.box,
  focused: fieldStyles.focused,
  invalid: { borderColor: theme.color.error },
  disabled: { opacity: theme.opacity.disabled },
  clear: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: withOpacity(theme.color.text, 0.08) },
  big: { fontFamily: theme.font.bold, fontSize: 24 },
  bigPrefix: { fontSize: 24, lineHeight: 32 },
  input: { flex: 1, minWidth: 0, paddingVertical: theme.space.md, color: theme.color.text, fontFamily: theme.font.regular, fontSize: 15 }
})
