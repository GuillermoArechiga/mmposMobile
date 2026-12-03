import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { theme } from '../theme/theme'
import { Text } from './Text'

type Props = {
  label: string
  value: ReactNode
  /** Bold, with a rule above: a total under a list of amounts. */
  total?: boolean
  /** Colour of the value (state: short/over). */
  valueColor?: string
}

/** "label ........ value": one line of a statement (cash count, payments, totals). */
export function KeyValue({ label, value, total, valueColor }: Props) {
  return (
    <View style={[styles.row, total ? styles.total : null]}>
      <Text numberOfLines={2} weight={total ? 'semibold' : 'regular'} style={styles.label}>
        {label}
      </Text>
      {typeof value === 'string' ? (
        <Text weight={total ? 'bold' : 'medium'} style={[styles.value, valueColor ? { color: valueColor } : null]}>
          {value}
        </Text>
      ) : (
        value
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.space.lg, paddingVertical: theme.space.xs },
  total: { marginTop: theme.space.xs, paddingTop: theme.space.sm, borderTopWidth: theme.borderWidth, borderTopColor: theme.color.border },
  label: { flex: 1 },
  value: { fontVariant: ['tabular-nums'] }
})
