import { useState } from 'react'
import { Pressable, StyleSheet, TextInput, View } from 'react-native'
import { Check, ChevronDown } from 'lucide-react-native'
import { PHONE_PREFIXES } from '../data/phonePrefixes'
import { withOpacity } from '../theme/color'
import { theme } from '../theme/theme'
import { CountryFlag } from './CountryFlag'
import { fieldStyles } from './TextField'
import { SheetModal } from './SheetModal'
import { Text } from './Text'
import { formatNational, maxDigits } from './phoneFormat'

/** Country names in the app language ("México" / "Mexico"); the ISO code where Intl has no names. */
function regionNamer(locale: string): (iso: string) => string {
  try {
    const names = new Intl.DisplayNames([locale], { type: 'region' })
    return (iso) => names.of(iso) ?? iso
  } catch {
    return (iso) => iso
  }
}

type Props = {
  label: string
  prefix: string
  number: string
  onPrefixChange: (prefix: string) => void
  /** Digits only; spacing is display-only. */
  onNumberChange: (digits: string) => void
  locale: string
  pickerTitle: string
  placeholder?: string
  error?: string | null
}

/** The web's PhoneInput: flag + dial code picker and the number as ONE field (one border, one focus ring). */
export function PhoneInput({ label, prefix, number, onPrefixChange, onNumberChange, locale, pickerTitle, placeholder = '833 123 4567', error }: Props) {
  const [open, setOpen] = useState(false)
  const [focused, setFocused] = useState(false)
  const selected = PHONE_PREFIXES.find((p) => p.value === prefix) ?? PHONE_PREFIXES[0]
  const countryName = regionNamer(locale)

  return (
    <View style={styles.wrap}>
      <Text variant="caption" weight="medium" style={styles.label}>
        {label}
      </Text>
      <View style={[fieldStyles.box, styles.box, focused ? fieldStyles.focused : null, error ? styles.invalid : null]}>
        <Pressable onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={`${countryName(selected.iso)} ${selected.value}`} style={styles.prefix}>
          <CountryFlag iso={selected.iso} />
          <Text variant="caption" weight="medium" style={styles.code}>
            {selected.value}
          </Text>
          <ChevronDown size={14} color={theme.color.textFaint} />
        </Pressable>
        <View style={styles.divider} />
        <TextInput
          value={formatNational(number)}
          onChangeText={(text) => onNumberChange(text.replace(/\D/g, '').slice(0, maxDigits(selected.value)))}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          keyboardType="phone-pad"
          autoComplete="tel"
          textContentType="telephoneNumber"
          returnKeyType="done"
          blurOnSubmit
          placeholder={placeholder}
          placeholderTextColor={withOpacity(theme.color.text, 0.3)}
          selectionColor={theme.color.primary}
          style={styles.input}
          accessibilityLabel={label}
        />
      </View>
      {error ? (
        <Text variant="caption" tone="error">
          {error}
        </Text>
      ) : null}
      <SheetModal visible={open} title={pickerTitle} onClose={() => setOpen(false)}>
        {PHONE_PREFIXES.map((p) => {
          const on = p.value === selected.value
          return (
            <Pressable
              key={p.value}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              onPress={() => {
                onPrefixChange(p.value)
                setOpen(false)
              }}
              style={[styles.option, on ? styles.optionOn : null]}
            >
              <CountryFlag iso={p.iso} />
              <Text tone={on ? 'primary' : 'default'} style={styles.flex} numberOfLines={1}>
                {countryName(p.iso)}
              </Text>
              <Text variant="caption" tone="muted">
                {p.value}
              </Text>
              {on ? <Check size={14} color={theme.color.primary} /> : null}
            </Pressable>
          )
        })}
      </SheetModal>
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { gap: theme.space.sm },
  label: { color: withOpacity(theme.color.text, 0.8) },
  box: { paddingHorizontal: 0, gap: 0 },
  invalid: { borderColor: theme.color.error },
  prefix: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm, paddingLeft: theme.space.md, paddingRight: theme.space.md, alignSelf: 'stretch' },
  code: { color: withOpacity(theme.color.text, 0.8), fontVariant: ['tabular-nums'] },
  divider: { width: 1, alignSelf: 'stretch', marginVertical: theme.space.md, backgroundColor: withOpacity(theme.color.text, 0.15) },
  input: { flex: 1, minWidth: 0, paddingHorizontal: theme.space.md, paddingVertical: theme.space.md, color: theme.color.text, fontFamily: theme.font.regular, fontSize: 15, fontVariant: ['tabular-nums'] },
  option: { minHeight: theme.touch.minTarget, flexDirection: 'row', alignItems: 'center', gap: theme.space.md, paddingHorizontal: theme.space.md, borderRadius: theme.radius.selector },
  optionOn: { backgroundColor: theme.color.primaryTint },
  flex: { flex: 1 }
})
