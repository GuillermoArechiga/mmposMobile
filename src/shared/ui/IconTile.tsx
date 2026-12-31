import { StyleSheet, View } from 'react-native'
import type { LucideIcon } from 'lucide-react-native'
import { withOpacity } from '../theme/color'
import { theme } from '../theme/theme'
import { toneColors, type Tone } from './tone'

/** Of a row; a card has 44, and what a whole screen is about 52. */
export const ICON_TILE = 36

type Props = {
  icon: LucideIcon
  tone?: Tone
  /** A colour of its own (a section's, a category's), in place of the tone's. */
  color?: string
  size?: number
  round?: boolean
}

/** The one tinted square (or circle) with an icon: at the start of a row, on a card, over a title. */
export function IconTile({ icon: Icon, tone = 'neutral', color, size = ICON_TILE, round = false }: Props) {
  const { fg, bg } = color ? { fg: color, bg: withOpacity(color, 0.12) } : toneColors(tone)
  const radius = round ? size / 2 : size < ICON_TILE ? theme.radius.selector : size < 52 ? theme.radius.box : theme.radius.hero
  return (
    <View style={[styles.tile, { width: size, height: size, borderRadius: radius, backgroundColor: bg }]}>
      <Icon size={Math.round(size * 0.48)} color={fg} />
    </View>
  )
}

const styles = StyleSheet.create({
  tile: { alignItems: 'center', justifyContent: 'center' }
})
