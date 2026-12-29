import { useId } from 'react'
import { StyleSheet } from 'react-native'
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg'

/** A diagonal gradient behind its parent's content (the web's bg-gradient-to-br). The parent clips the corners. */
export function GradientFill({ from, to }: { from: string; to: string }) {
  // An SVG reference cannot carry the colons of a React id.
  const id = `fill${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  return (
    <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={from} />
          <Stop offset="1" stopColor={to} />
        </LinearGradient>
      </Defs>
      <Rect width="100%" height="100%" fill={`url(#${id})`} />
    </Svg>
  )
}
