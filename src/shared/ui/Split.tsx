import { useState, type ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { theme } from '../theme/theme'

/** Two blocks side by side in these proportions where there is room for both, else one above the other. */
export function Split({ weights, minWidth = 760, left, right }: { weights: readonly [number, number]; minWidth?: number; left: ReactNode; right: ReactNode }) {
  const [width, setWidth] = useState(0)
  const beside = width >= minWidth
  return (
    <View style={[styles.blocks, beside ? styles.beside : null]} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <View style={[styles.blocks, beside ? { flex: weights[0], minWidth: 0 } : null]}>{left}</View>
      <View style={[styles.blocks, beside ? { flex: weights[1], minWidth: 0 } : null]}>{right}</View>
    </View>
  )
}

const styles = StyleSheet.create({
  blocks: { gap: theme.space.lg },
  beside: { flexDirection: 'row', alignItems: 'flex-start' }
})
