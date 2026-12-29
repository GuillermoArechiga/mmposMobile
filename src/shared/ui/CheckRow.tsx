import { Pressable, StyleSheet, View } from 'react-native'
import { Check } from 'lucide-react-native'
import { theme } from '../theme/theme'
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
      <View style={[styles.box, checked ? styles.boxOn : null]}>{checked ? <Check size={14} color={theme.color.on.primary} strokeWidth={3} /> : null}</View>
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
  box: { width: 22, height: 22, borderRadius: theme.radius.selector, borderWidth: 1.5, borderColor: theme.color.textFaint, alignItems: 'center', justifyContent: 'center' },
  boxOn: { borderColor: theme.color.primary, backgroundColor: theme.color.primary },
  label: { flexShrink: 1 }
})
