import { StyleSheet, View } from 'react-native'
import { Check } from 'lucide-react-native'
import { theme } from '../theme/theme'

/** The mark of a choice: round when only one can be chosen, square when several can. The row it is in says the rest. */
export function SelectMark({ selected, square = false, color = theme.color.primary }: { selected: boolean; square?: boolean; color?: string }) {
  return (
    <View style={[styles.mark, square ? styles.square : null, selected ? { borderColor: color, backgroundColor: color } : null]}>
      {selected ? <Check size={14} color={theme.color.on.primary} strokeWidth={3} /> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  mark: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: theme.color.textFaint, alignItems: 'center', justifyContent: 'center' },
  square: { borderRadius: theme.radius.field }
})
