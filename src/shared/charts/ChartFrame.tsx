import { useState, type ReactNode } from 'react'
import { StyleSheet, View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native'
import Svg, { Line, Text as SvgText } from 'react-native-svg'
import { theme } from '../theme/theme'
import { niceTicks } from './scale'

export const Y_AXIS_WIDTH = 52
const X_AXIS_HEIGHT = 22
const TOP_PAD = 8

export type Geometry = {
  /** Left edge and width of the plotting area. */
  left: number
  width: number
  /** y pixel for a value. */
  y: (value: number) => number
  /** Bottom of the plotting area. */
  bottom: number
}

type Props = {
  height: number
  /** Largest value the chart must show. */
  max: number
  formatY: (value: number) => string
  /** Pixel-geometry render prop: series are drawn by the specific chart. */
  children: (geometry: Geometry) => ReactNode
  /** Called with the touch x (inside the plot) while the finger is down/moving; null when it lifts. */
  onTouch?: (x: number | null, geometry: Geometry) => void
  /** Overlay (tooltip) drawn above the plot. */
  overlay?: ReactNode
}

/** Axes, gridlines and touch handling shared by every chart. */
export function ChartFrame({ height, max, formatY, children, onTouch, overlay }: Props) {
  const [width, setWidth] = useState(0)
  const { max: top, ticks } = niceTicks(max)
  const bottom = height - X_AXIS_HEIGHT
  const plotHeight = bottom - TOP_PAD
  const geometry: Geometry = {
    left: Y_AXIS_WIDTH,
    width: Math.max(0, width - Y_AXIS_WIDTH - 4),
    bottom,
    y: (value) => TOP_PAD + plotHeight - (Math.max(0, value) / top) * plotHeight
  }

  const touch = (event: GestureResponderEvent) => onTouch?.(event.nativeEvent.locationX, geometry)

  return (
    <View
      style={{ height }}
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
      onStartShouldSetResponder={() => Boolean(onTouch)}
      onMoveShouldSetResponder={() => Boolean(onTouch)}
      onResponderGrant={touch}
      onResponderMove={touch}
      onResponderRelease={() => onTouch?.(null, geometry)}
      onResponderTerminate={() => onTouch?.(null, geometry)}
    >
      {width > 0 ? (
        <Svg width={width} height={height}>
          {ticks.map((tick) => (
            <Line
              key={tick}
              x1={geometry.left}
              x2={geometry.left + geometry.width}
              y1={geometry.y(tick)}
              y2={geometry.y(tick)}
              stroke={theme.color.border}
              strokeWidth={1}
              strokeDasharray={tick === 0 ? undefined : '3 3'}
            />
          ))}
          {ticks.map((tick) => (
            <SvgText
              key={`t${tick}`}
              x={Y_AXIS_WIDTH - 6}
              y={geometry.y(tick) + 3}
              fontSize={10}
              fontFamily={theme.font.regular}
              fill={theme.color.textMuted}
              textAnchor="end"
            >
              {formatY(tick)}
            </SvgText>
          ))}
          {children(geometry)}
        </Svg>
      ) : null}
      {overlay}
    </View>
  )
}

export const chartStyles = StyleSheet.create({
  tooltip: {
    position: 'absolute',
    top: 0,
    minWidth: 120,
    padding: theme.space.md,
    gap: theme.space.xs,
    borderRadius: theme.radius.field,
    borderWidth: theme.borderWidth,
    borderColor: theme.color.border,
    backgroundColor: theme.color.surface
  }
})
