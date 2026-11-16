import { Pressable, StyleSheet, View } from 'react-native'
import { ChevronLeft, ChevronRight } from 'lucide-react-native'
import { theme } from '../theme/theme'
import { Text } from './Text'

/** ‹ November 2026 › : steps one month at a time. `label` is already formatted for the language. */
export function MonthStepper({ label, onPrev, onNext, prevLabel, nextLabel, disabled }: { label: string; onPrev: () => void; onNext: () => void; prevLabel: string; nextLabel: string; disabled?: boolean }) {
  return (
    <View style={styles.row}>
      <Pressable onPress={onPrev} disabled={disabled} accessibilityRole="button" accessibilityLabel={prevLabel} style={styles.button}>
        <ChevronLeft size={18} color={theme.color.text} />
      </Pressable>
      <Text weight="bold" style={styles.label}>
        {label}
      </Text>
      <Pressable onPress={onNext} disabled={disabled} accessibilityRole="button" accessibilityLabel={nextLabel} style={styles.button}>
        <ChevronRight size={18} color={theme.color.text} />
      </Pressable>
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm },
  button: { width: theme.touch.minTarget, height: theme.touch.minTarget, alignItems: 'center', justifyContent: 'center', borderRadius: theme.radius.field, borderWidth: theme.borderWidth, borderColor: theme.color.neutral },
  label: { flex: 1, textAlign: 'center', textTransform: 'capitalize' }
})
