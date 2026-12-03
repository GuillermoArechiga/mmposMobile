import { StyleSheet, View } from 'react-native'
import Svg, { Circle, Path, Rect } from 'react-native-svg'
import { theme } from '../theme/theme'
import { Text } from './Text'

// Small drawn flags (port of mmPosWeb core/components/CountryFlag.jsx). Emoji flags render inconsistently, and at
// 20×14 px the emblems would be noise, so these are simplified on purpose.

const STRIPES: Record<string, ['h' | 'v', string[]]> = {
  AR: ['h', ['#74acdf', '#fff', '#74acdf']],
  BO: ['h', ['#d52b1e', '#f9e300', '#007934']],
  CO: ['h', ['#fcd116', '#fcd116', '#003893', '#ce1126']],
  CR: ['h', ['#002b7f', '#fff', '#ce1126', '#ce1126', '#fff', '#002b7f']],
  EC: ['h', ['#ffdd00', '#ffdd00', '#034ea2', '#ed1c24']],
  ES: ['h', ['#aa151b', '#f1bf00', '#f1bf00', '#aa151b']],
  GT: ['v', ['#4997d0', '#fff', '#4997d0']],
  HN: ['h', ['#0073cf', '#fff', '#0073cf']],
  MX: ['v', ['#006847', '#fff', '#ce1126']],
  NI: ['h', ['#0067c6', '#fff', '#0067c6']],
  PE: ['v', ['#d91023', '#fff', '#d91023']],
  PY: ['h', ['#d52b1e', '#fff', '#0038a8']],
  SV: ['h', ['#0f47af', '#fff', '#0f47af']],
  VE: ['h', ['#ffcc00', '#00247d', '#cf142b']]
}

const EMBLEMS: Record<string, React.ReactNode> = {
  AR: <Circle cx={10} cy={7} r={1.5} fill="#f6b40e" />,
  MX: <Circle cx={10} cy={7} r={1.6} fill="#8c5a2b" />
}

function Stripes({ dir, colors }: { dir: 'h' | 'v'; colors: string[] }) {
  const size = (dir === 'h' ? 14 : 20) / colors.length
  return (
    <>
      {colors.map((fill, i) =>
        dir === 'h' ? <Rect key={i} y={i * size} width={20} height={size + 0.05} fill={fill} /> : <Rect key={i} x={i * size} width={size + 0.05} height={14} fill={fill} />
      )}
    </>
  )
}

const CUSTOM: Record<string, React.ReactNode> = {
  US: (
    <>
      <Rect width={20} height={14} fill="#fff" />
      {[0, 2, 4, 6, 8, 10, 12].map((y) => (
        <Rect key={y} y={y} width={20} height={1.08} fill="#b22234" />
      ))}
      <Rect width={9} height={7.5} fill="#3c3b6e" />
    </>
  ),
  CL: (
    <>
      <Rect width={20} height={7} fill="#fff" />
      <Rect y={7} width={20} height={7} fill="#d52b1e" />
      <Rect width={7} height={7} fill="#0039a6" />
      <Circle cx={3.5} cy={3.5} r={1.2} fill="#fff" />
    </>
  ),
  PA: (
    <>
      <Rect width={20} height={14} fill="#fff" />
      <Rect x={10} width={10} height={7} fill="#da121a" />
      <Rect y={7} width={10} height={7} fill="#072357" />
      <Circle cx={5} cy={3.5} r={1.3} fill="#072357" />
      <Circle cx={15} cy={10.5} r={1.3} fill="#da121a" />
    </>
  ),
  UY: (
    <>
      {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
        <Rect key={i} y={i * (14 / 9)} width={20} height={14 / 9 + 0.05} fill={i % 2 ? '#0038a8' : '#fff'} />
      ))}
      <Rect width={8} height={(14 / 9) * 5} fill="#fff" />
      <Circle cx={4} cy={3.9} r={1.8} fill="#fcd116" />
    </>
  ),
  GB: (
    <>
      <Rect width={20} height={14} fill="#012169" />
      <Path d="M0 0L20 14M20 0L0 14" stroke="#fff" strokeWidth={2.8} />
      <Path d="M0 0L20 14M20 0L0 14" stroke="#c8102e" strokeWidth={1} />
      <Path d="M10 0V14M0 7H20" stroke="#fff" strokeWidth={4.2} />
      <Path d="M10 0V14M0 7H20" stroke="#c8102e" strokeWidth={2.4} />
    </>
  )
}

/** A 20×14 flag for an ISO country code (falls back to the code itself in small caps). */
export function CountryFlag({ iso, scale = 1 }: { iso: string; scale?: number }) {
  const stripes = STRIPES[iso]
  const body = CUSTOM[iso] ?? (stripes ? (
    <>
      <Stripes dir={stripes[0]} colors={stripes[1]} />
      {EMBLEMS[iso]}
    </>
  ) : null)
  if (!body) {
    return (
      <Text variant="label" weight="semibold">
        {iso}
      </Text>
    )
  }
  return (
    <View style={[styles.frame, { width: 20 * scale, height: 14 * scale }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={20 * scale} height={14 * scale} viewBox="0 0 20 14">
        {body}
      </Svg>
    </View>
  )
}

const styles = StyleSheet.create({
  frame: { overflow: 'hidden', borderRadius: 3, borderWidth: StyleSheet.hairlineWidth, borderColor: theme.color.border }
})
