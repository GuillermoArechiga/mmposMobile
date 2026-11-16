/** Pure chart maths (no React), so it is unit-tested under plain `node --test`. */

/** A "nice" axis maximum and ticks: 0, step, 2·step … covering `max` with about `count` gridlines. */
export function niceTicks(max: number, count = 4): { max: number; ticks: number[] } {
  const safe = Number.isFinite(max) && max > 0 ? max : 1
  const rough = safe / count
  const magnitude = 10 ** Math.floor(Math.log10(rough))
  const normalized = rough / magnitude
  const step = (normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 2.5 ? 2.5 : normalized <= 5 ? 5 : 10) * magnitude
  const top = Math.ceil(safe / step) * step
  const ticks: number[] = []
  for (let value = 0; value <= top + step / 1000; value += step) ticks.push(Math.round(value * 1e6) / 1e6)
  return { max: top, ticks }
}

/** x of point `index` of `count` evenly spaced across [left, left + width] (a lone point sits in the middle). */
export function pointX(index: number, count: number, left: number, width: number): number {
  if (count <= 1) return left + width / 2
  return left + (index / (count - 1)) * width
}

/** Centre x of band `index` of `count` bands across [left, left + width]. */
export function bandX(index: number, count: number, left: number, width: number): number {
  const band = width / Math.max(1, count)
  return left + band * index + band / 2
}

/** Which point/band a touch at `x` is closest to (clamped), or null when there is nothing to pick. */
export function nearestIndex(x: number, count: number, left: number, width: number, bands: boolean): number | null {
  if (count <= 0 || width <= 0) return null
  const ratio = Math.min(1, Math.max(0, (x - left) / width))
  const index = bands ? Math.floor(ratio * count) : Math.round(ratio * (count - 1))
  return Math.min(count - 1, Math.max(0, index))
}

/**
 * Splits a series with gaps (null = "no data yet") into runs of consecutive points, so a line is drawn
 * only where there is data and today's line stops where the day actually is.
 */
export function runs<T>(values: readonly (T | null | undefined)[]): { index: number; value: T }[][] {
  const out: { index: number; value: T }[][] = []
  let current: { index: number; value: T }[] = []
  values.forEach((value, index) => {
    if (value === null || value === undefined) {
      if (current.length) out.push(current)
      current = []
    } else current.push({ index, value })
  })
  if (current.length) out.push(current)
  return out
}

/** SVG path through points: straight segments (a single point becomes a zero-length dot-able segment). */
export function linePath(points: readonly { x: number; y: number }[]): string {
  if (points.length === 0) return ''
  const [first, ...rest] = points
  const head = `M${first.x.toFixed(1)} ${first.y.toFixed(1)}`
  if (rest.length === 0) return `${head} L${first.x.toFixed(1)} ${first.y.toFixed(1)}`
  return head + rest.map((p) => ` L${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('')
}

/** Every `n`th label is shown so a long axis stays legible (first and last are always kept when `keepEnds`). */
export function visibleLabels(count: number, maxLabels: number, keepEnds = true): boolean[] {
  if (count <= maxLabels) return Array<boolean>(count).fill(true)
  const every = Math.ceil(count / maxLabels)
  return Array.from({ length: count }, (_, i) => i % every === 0 || (keepEnds && i === count - 1 && (count - 1) % every >= every / 2))
}

/**
 * SVG path of each donut segment (outer radius `outer`, inner `inner`, `gapPx` between segments), starting at the
 * top and going clockwise. A zero-value part yields null. A single full part is drawn as two half arcs.
 */
export function donutSegments(values: readonly number[], outer: number, inner: number, gapPx = 0): (string | null)[] {
  const total = values.reduce((sum, v) => sum + Math.max(0, v), 0)
  if (total <= 0) return values.map(() => null)
  const cx = outer
  const cy = outer
  const point = (r: number, angle: number) => `${(cx + r * Math.sin(angle)).toFixed(2)} ${(cy - r * Math.cos(angle)).toFixed(2)}`
  let start = 0
  return values.map((raw) => {
    const value = Math.max(0, raw)
    if (value === 0) return null
    const sweep = (value / total) * Math.PI * 2
    const gap = values.filter((v) => v > 0).length > 1 ? gapPx / outer : 0
    const a0 = start + gap / 2
    const a1 = start + sweep - gap / 2
    start += sweep
    if (sweep >= Math.PI * 2 - 1e-6) {
      return `M${point(outer, 0)} A${outer} ${outer} 0 1 1 ${point(outer, Math.PI)} A${outer} ${outer} 0 1 1 ${point(outer, 0)} M${point(inner, 0)} A${inner} ${inner} 0 1 0 ${point(inner, Math.PI)} A${inner} ${inner} 0 1 0 ${point(inner, 0)} Z`
    }
    const large = a1 - a0 > Math.PI ? 1 : 0
    return `M${point(outer, a0)} A${outer} ${outer} 0 ${large} 1 ${point(outer, a1)} L${point(inner, a1)} A${inner} ${inner} 0 ${large} 0 ${point(inner, a0)} Z`
  })
}
