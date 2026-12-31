import { Pressable, StyleSheet, View } from 'react-native'
import type { LucideIcon } from 'lucide-react-native'
import { theme } from '@/shared/theme/theme'
import { Text } from '@/shared/ui/Text'
import { toneColors, type Tone } from '@/shared/ui/tone'

type Props = {
  icon: LucideIcon
  label: string
  tone?: Tone
  /** On the icon's corner: how many, or what is wrong. */
  mark?: string | null
  onPress: () => void
}

/** An icon of the top bar, with the little mark the desktop's have. `label` says it all to a screen reader. */
export function BarButton({ icon: Icon, label, tone = 'neutral', mark, onPress }: Props) {
  const color = tone === 'neutral' ? theme.color.text : toneColors(tone).fg
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [styles.button, pressed ? styles.pressed : null]}>
      <Icon size={20} color={color} />
      {mark ? (
        <View style={[styles.mark, { backgroundColor: color }]}>
          <Text style={styles.markText}>{mark}</Text>
        </View>
      ) : null}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  button: {
    width: theme.touch.minTarget,
    height: theme.touch.minTarget,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: theme.radius.selector
  },
  pressed: { backgroundColor: theme.color.page },
  mark: {
    position: 'absolute',
    top: 4,
    right: 2,
    minWidth: 16,
    height: 16,
    paddingHorizontal: 3,
    borderRadius: theme.radius.pill,
    alignItems: 'center',
    justifyContent: 'center'
  },
  markText: {
    fontFamily: theme.font.bold,
    fontSize: 9,
    lineHeight: 12,
    color: theme.color.surface
  }
})
