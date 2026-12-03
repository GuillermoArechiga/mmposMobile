import { useState, type ReactNode } from 'react'
import { View } from 'react-native'
import { G, Rect, Text as SvgText } from 'react-native-svg'
import { theme } from '../theme/theme'
import { ChartFrame, chartStyles, type Geometry } from './ChartFrame'
import { bandX, nearestIndex, visibleLabels } from './scale'

export type BarDatum = {
  key: string
  label: string
  /** null = nothing to draw (e.g. hours still to come). */
  value: number | null
  /** Drawn at full strength; others are dimmed (the busiest hour). */
  highlight?: boolean
}

type Props = {
  bars: BarDatum[]
  color?: string
  height?: number
  formatY: (value: number) => string
  renderTooltip?: (bar: BarDatum, index: number) => ReactNode
  maxLabels?: number
  maxBarWidth?: number
}

/** Vertical bar chart with a highlighted bar, axes and a touch tooltip (react-native-svg). */
export function BarsChart({ bars, color = theme.color.chart.subject, height = 220, formatY, renderTooltip, maxLabels = 7, maxBarWidth = 22 }: Props) {
  const [active, setActive] = useState<number | null>(null)
  const max = Math.max(0, ...bars.map((b) => b.value ?? 0))
  const shown = visibleLabels(bars.length, maxLabels)
  const anyHighlight = bars.some((b) => b.highlight)

  const draw = (g: Geometry) => (
    <>
      {bars.map((bar, i) => {
        const cx = bandX(i, bars.length, g.left, g.width)
        const barWidth = Math.min(maxBarWidth, (g.width / Math.max(1, bars.length)) * 0.7)
        const top = g.y(bar.value ?? 0)
        return (
          <G key={bar.key}>
            {bar.value !== null ? (
              <Rect
                x={cx - barWidth / 2}
                y={top}
                width={barWidth}
                height={Math.max(0, g.bottom - top)}
                rx={3}
                fill={color}
                fillOpacity={active === i || bar.highlight || !anyHighlight ? 1 : 0.55}
              />
            ) : null}
            {shown[i] ? (
              <SvgText x={cx} y={g.bottom + 15} fontSize={10} fontFamily={theme.font.regular} fill={theme.color.textMuted} textAnchor="middle">
                {bar.label}
              </SvgText>
            ) : null}
          </G>
        )
      })}
    </>
  )

  const left = active !== null && bars.length > 0 ? active / Math.max(1, bars.length - 1) : 0
  return (
    <ChartFrame
      height={height}
      max={max}
      formatY={formatY}
      onTouch={(x, g) => setActive(x === null ? null : nearestIndex(x, bars.length, g.left, g.width, true))}
      overlay={
        active !== null && renderTooltip ? (
          <View pointerEvents="none" style={[chartStyles.tooltip, left > 0.55 ? { left: 56 } : { right: 4 }]}>
            {renderTooltip(bars[active], active)}
          </View>
        ) : null
      }
    >
      {draw}
    </ChartFrame>
  )
}
