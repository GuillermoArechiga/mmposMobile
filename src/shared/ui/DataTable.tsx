import { Fragment, useState, type ReactNode } from 'react'
import { Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { theme } from '../theme/theme'
import { Text } from './Text'

export type Column<T> = {
  key: string
  /** Empty for a column of buttons. */
  label: string
  /** The narrowest it gets; the columns share what is left of a wide screen. */
  width: number
  right?: boolean
  /** Plain text (or null, a dash) is drawn in the table's own way. */
  cell: (row: T) => ReactNode
}

type Props<T> = {
  columns: readonly Column<T>[]
  rows: readonly T[]
  rowKey: (row: T) => string
  /** With `rowLabel`, what a screen reader says for the row. */
  onPress?: (row: T) => void
  rowLabel?: (row: T) => string
  /** What a row shows under it, while it is open. */
  expanded?: (row: T) => ReactNode
}

/** The desktop's tables: they scroll sideways where their columns do not fit. */
export function DataTable<T>({ columns, rows, rowKey, onPress, rowLabel, expanded }: Props<T>) {
  const [available, setAvailable] = useState(0)
  const needed = columns.reduce((sum, column) => sum + column.width, 0)
  const cells = (content: (column: Column<T>) => ReactNode) =>
    columns.map((column) => (
      <View key={column.key} style={[styles.cell, { flexBasis: column.width, flexGrow: column.width }]}>
        {content(column)}
      </View>
    ))
  return (
    <View style={styles.frame} onLayout={(e) => setAvailable(e.nativeEvent.layout.width)}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <View style={{ width: Math.max(needed, available - 2 * theme.borderWidth) }}>
          <View style={[styles.row, styles.head]}>
            {cells((column) => (
              <Text variant="label" weight="semibold" tone="muted" numberOfLines={1} style={column.right ? styles.right : null}>
                {column.label.toUpperCase()}
              </Text>
            ))}
          </View>
          {rows.map((row) => {
            const content = cells((column) => {
              const value = column.cell(row)
              if (value !== null && typeof value !== 'string') return value
              return (
                <Text variant="caption" tone="secondary" numberOfLines={2} style={column.right ? styles.right : null}>
                  {value || '—'}
                </Text>
              )
            })
            const under = expanded?.(row)
            return (
              <Fragment key={rowKey(row)}>
                {onPress ? (
                  <Pressable onPress={() => onPress(row)} accessibilityRole="button" accessibilityState={expanded ? { expanded: Boolean(under) } : undefined} accessibilityLabel={rowLabel?.(row)} style={({ pressed }) => [styles.row, pressed ? styles.pressed : null]}>
                    {content}
                  </Pressable>
                ) : (
                  <View style={styles.row}>{content}</View>
                )}
                {under}
              </Fragment>
            )
          })}
        </View>
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  frame: { borderRadius: theme.radius.card, borderWidth: theme.borderWidth, borderColor: theme.color.border, backgroundColor: theme.color.surface, overflow: 'hidden' },
  row: { minHeight: 56, flexDirection: 'row', alignItems: 'center', borderBottomWidth: theme.borderWidth, borderBottomColor: theme.color.border },
  head: { minHeight: 40 },
  pressed: { backgroundColor: theme.color.primaryTint },
  cell: { flexShrink: 0, minWidth: 0, paddingHorizontal: theme.space.md, alignItems: 'stretch' },
  right: { textAlign: 'right' }
})
