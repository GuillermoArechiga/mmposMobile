import { Pressable, StyleSheet } from 'react-native'
import { theme } from '../theme/theme'
import { SelectMark } from './SelectMark'
import { Text } from './Text'

/** The desktop's checkbox with its words; `boxed` draws the border around it (one of several in a grid). */
export function CheckRow({ label, checked, onChange, boxed = false }: { label: string; checked: boolean; onChange: (checked: boolean) => void; boxed?: boolean }) {
  return (
    <Pressable
      onPress={() => onChange(!checked)}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={label}
      style={({ pressed }) => [styles.row, boxed ? styles.boxed : null, boxed && checked ? styles.boxedOn : null, pressed ? styles.pressed : null]}
    >
      <SelectMark selected={checked} square />
      <Text style={styles.label} numberOfLines={boxed ? 1 : 2}>
        {label}
      </Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  row: { minHeight: theme.touch.minTarget, flexDirection: 'row', alignItems: 'center', gap: theme.space.sm },
  boxed: { paddingHorizontal: theme.space.md, borderRadius: theme.radius.box, borderWidth: theme.borderWidth, borderColor: theme.color.border },
  boxedOn: { borderColor: theme.color.primary, backgroundColor: theme.color.primaryTint },
  pressed: { opacity: 0.7 },
  label: { flexShrink: 1 }
})
