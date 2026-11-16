import { StyleSheet, View } from 'react-native'
import { ArrowDownRight, ArrowUpRight } from 'lucide-react-native'
import { Text } from './Text'
import { toneColors } from './tone'

/** "↗ 12.5%" coloured by direction (arrow and sign carry the meaning too, never colour alone). */
export function ChangeBadge({ value, format }: { value: number; format: (abs: number) => string }) {
  const up = value >= 0
  const color = toneColors(up ? 'success' : 'error').fg
  const Icon = up ? ArrowUpRight : ArrowDownRight
  return (
    <View style={styles.row}>
      <Icon size={13} color={color} />
      <Text variant="caption" weight="semibold" style={{ color }}>
        {format(Math.abs(value))}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center', gap: 2 } })
