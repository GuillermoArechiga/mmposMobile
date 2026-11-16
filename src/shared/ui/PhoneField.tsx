import { StyleSheet, View } from 'react-native'
import { PHONE_PREFIXES } from '../data/phonePrefixes'
import { theme } from '../theme/theme'
import { SelectField } from './SelectField'
import { TextField } from './TextField'

/** Country dial code + number: two fields, one value pair. */
export function PhoneField({ prefixLabel, label, prefix, phone, onChange, error }: { prefixLabel: string; label: string; prefix: string; phone: string; onChange: (next: { prefix: string; phone: string }) => void; error?: string | null }) {
  return (
    <View style={styles.wrap}>
      <SelectField label={prefixLabel} value={prefix || '+52'} options={PHONE_PREFIXES.map((p) => ({ value: p.value as string, label: `${p.flag} ${p.value}` }))} onChange={(next) => onChange({ prefix: next, phone })} />
      <TextField label={label} value={phone} onChangeText={(text) => onChange({ prefix, phone: text })} keyboardType="phone-pad" autoComplete="tel" error={error} />
    </View>
  )
}

const styles = StyleSheet.create({ wrap: { gap: theme.space.md } })
