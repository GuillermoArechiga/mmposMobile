import { Children, useState, type ReactNode } from 'react'
import { StyleSheet, View, useWindowDimensions, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native'
import { theme } from '../theme/theme'
import { cellWidth, columnsFor } from '../layout/windowClass.ts'

/**
 * Tiles in as many columns as fit: two on a phone, three to six on a tablet. Every child gets a cell of the same
 * width and the cells of a row are the same height, so a tile just fills its cell (no percentage widths in tiles).
 * `minItem` is the narrowest a tile may get; `max` caps the columns (six KPI tiles read best as 3 + 3).
 */
export function ResponsiveGrid({ children, minItem = 160, max = 6, gap = theme.space.md, style }: { children: ReactNode; minItem?: number; max?: number; gap?: number; style?: StyleProp<ViewStyle> }) {
  const window = useWindowDimensions().width
  // Measured once laid out; until then the window width is a good enough guess (never wider than the grid).
  const [measured, setMeasured] = useState<number | null>(null)
  const width = measured ?? window
  const columns = columnsFor(width, minItem, gap, max)
  const cell = cellWidth(width, columns, gap)
  return (
    <View style={[styles.grid, { gap }, style]} onLayout={(e: LayoutChangeEvent) => setMeasured(e.nativeEvent.layout.width)}>
      {Children.toArray(children).map((child, i) => (
        <View key={i} style={{ width: cell }}>
          {child}
        </View>
      ))}
    </View>
  )
}

const styles = StyleSheet.create({ grid: { flexDirection: 'row', flexWrap: 'wrap' } })
