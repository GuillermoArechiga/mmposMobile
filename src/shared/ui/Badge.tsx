import { StyleSheet, View } from 'react-native'
import { theme } from '../theme/theme'
import { Text } from './Text'
import { toneColors, type Tone } from './tone'

/** Small status pill. The label always says the state in words; colour only reinforces it. */
export function Badge({ label, tone = 'neutral' }: { label: string; tone?: Tone }) {
  const { fg, bg } = toneColors(tone)
  return (
    <View style={[styles.pill, { backgroundColor: bg }]}>
      <Text variant="label" weight="semibold" style={{ color: fg }}>
        {label}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  pill: {
    alignSelf: 'flex-start',
    paddingHorizontal: theme.space.md,
    paddingVertical: theme.space.xs,
    borderRadius: theme.radius.pill
  }
})
