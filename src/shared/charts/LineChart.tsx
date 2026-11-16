import { useState, type ReactNode } from 'react'
import { View } from 'react-native'
import { Circle, G, Line, Path, Text as SvgText } from 'react-native-svg'
import { theme } from '../theme/theme'
import { ChartFrame, chartStyles, type Geometry } from './ChartFrame'
import { linePath, nearestIndex, pointX, runs, visibleLabels } from './scale'

export type LineSeries = { key: string; color: string; width?: number; dashed?: boolean; /** Soft fill under the line (area chart). */ area?: boolean }
export type LineRow = { label: string } & Record<string, number | string | null | undefined>

type Props = {
  rows: LineRow[]
  series: LineSeries[]
  height?: number
  formatY: (value: number) => string
  /** Draws a dotted vertical line at this row ("now"). */
  referenceIndex?: number
  /** Content of the tooltip for the touched row. */
  renderTooltip?: (row: LineRow, index: number) => ReactNode
  maxLabels?: number
}

/** Multi-series line chart (react-native-svg). Gaps (null) break the line; touching shows the row's tooltip. */
export function LineChart({ rows, series, height = 240, formatY, referenceIndex, renderTooltip, maxLabels = 6 }: Props) {
  const [active, setActive] = useState<number | null>(null)
  const max = Math.max(0, ...rows.flatMap((row) => series.map((s) => Number(row[s.key] ?? 0))))
  const shown = visibleLabels(rows.length, maxLabels)

  const draw = (g: Geometry) => (
    <>
      {rows.map((row, i) =>
        shown[i] ? (
          <SvgText
            key={`x${i}`}
            x={pointX(i, rows.length, g.left, g.width)}
            y={g.bottom + 15}
            fontSize={10}
            fontFamily={theme.font.regular}
            fill={theme.color.textMuted}
            textAnchor="middle"
          >
            {row.label}
          </SvgText>
        ) : null
      )}
      {referenceIndex !== undefined && referenceIndex >= 0 && referenceIndex < rows.length ? (
        <Line
          x1={pointX(referenceIndex, rows.length, g.left, g.width)}
          x2={pointX(referenceIndex, rows.length, g.left, g.width)}
          y1={g.y(max)}
          y2={g.bottom}
          stroke={theme.color.textFaint}
          strokeDasharray="2 3"
        />
      ) : null}
      {[...series].reverse().map((s) =>
        runs(rows.map((row) => (row[s.key] === null || row[s.key] === undefined ? null : Number(row[s.key])))).map((run, r) => (
          <G key={`${s.key}${r}`}>
            {s.area && run.length > 1 ? (
              <Path
                d={`${linePath(run.map((p) => ({ x: pointX(p.index, rows.length, g.left, g.width), y: g.y(p.value) })))} L${pointX(run[run.length - 1].index, rows.length, g.left, g.width).toFixed(1)} ${g.bottom} L${pointX(run[0].index, rows.length, g.left, g.width).toFixed(1)} ${g.bottom} Z`}
                fill={s.color}
                fillOpacity={0.18}
              />
            ) : null}
          <Path
            d={linePath(run.map((p) => ({ x: pointX(p.index, rows.length, g.left, g.width), y: g.y(p.value) })))}
            stroke={s.color}
            strokeWidth={s.width ?? 2}
            strokeDasharray={s.dashed ? '5 4' : undefined}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
          </G>
        ))
      )}
      {active !== null
        ? series.map((s) => {
            const value = rows[active]?.[s.key]
            if (value === null || value === undefined) return null
            return (
              <Circle key={`d${s.key}`} cx={pointX(active, rows.length, g.left, g.width)} cy={g.y(Number(value))} r={4} fill={s.color} stroke={theme.color.surface} strokeWidth={2} />
            )
          })
        : null}
    </>
  )

  const left = active !== null && rows.length > 0 ? active / Math.max(1, rows.length - 1) : 0
  return (
    <ChartFrame
      height={height}
      max={max}
      formatY={formatY}
      onTouch={(x, g) => setActive(x === null ? null : nearestIndex(x, rows.length, g.left, g.width, false))}
      overlay={
        active !== null && renderTooltip ? (
          <View pointerEvents="none" style={[chartStyles.tooltip, left > 0.55 ? { left: 56 } : { right: 4 }]}>
            {renderTooltip(rows[active], active)}
          </View>
        ) : null
      }
    >
      {draw}
    </ChartFrame>
  )
}
