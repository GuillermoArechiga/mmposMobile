// The floor plan of an area, drawn read-only on the phone. It is designed on the main POS and stored as JSON text in
// `area.layout`. This is a port of the parts the phone needs from mmPosApp renderer table/floorPlan/floorPlan.js:
// keep the two in step (same units, same defaults, same tolerance for bad data). Pure: tested with node --test.

export const FLOOR_W = 1200
export const FLOOR_H = 800
export const GRID = 20

export const TABLE_SHAPES = ['square', 'rect', 'round', 'oval', 'booth', 'stool'] as const
export const DECOR_KINDS = ['bar', 'wall', 'door', 'window', 'plant', 'label', 'zone'] as const
export type TableShape = (typeof TABLE_SHAPES)[number]
export type DecorKind = (typeof DECOR_KINDS)[number]

export type FloorElement = {
  id: string
  kind: 'table' | DecorKind
  tableId?: string
  shape?: TableShape
  x: number
  y: number
  w: number
  h: number
  r: number
  label?: string
}
export type Layout = { elements: FloorElement[] }
export type Box = { x: number; y: number; w: number; h: number }

const SHAPE_DEFAULTS: Record<TableShape, { w: number; h: number }> = {
  square: { w: 80, h: 80 },
  rect: { w: 140, h: 80 },
  round: { w: 80, h: 80 },
  oval: { w: 140, h: 90 },
  booth: { w: 140, h: 100 },
  stool: { w: 40, h: 40 }
}
const DECOR_DEFAULTS: Record<DecorKind, { w: number; h: number }> = {
  bar: { w: 360, h: 60 },
  wall: { w: 240, h: 12 },
  door: { w: 80, h: 80 },
  window: { w: 120, h: 10 },
  plant: { w: 40, h: 40 },
  label: { w: 160, h: 40 },
  zone: { w: 300, h: 200 }
}
const MIN_SIZE: Record<string, number> = {
  wall: 6,
  window: 6,
  door: 40,
  plant: 20,
  label: 40,
  zone: 60,
  bar: 30,
  table: 30
}
const MAX_ELEMENTS = 400

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const isShape = (v: unknown): v is TableShape => TABLE_SHAPES.includes(v as TableShape)
const isDecor = (v: unknown): v is DecorKind => DECOR_KINDS.includes(v as DecorKind)

export const normalizeRotation = (r: unknown) => ((Math.round(isNum(r) ? r : 0) % 360) + 360) % 360

function clampToFloor(el: FloorElement): FloorElement {
  const min = MIN_SIZE[el.kind] ?? 20
  const w = clamp(el.w, min, FLOOR_W)
  const h = clamp(el.h, min, FLOOR_H)
  return {
    ...el,
    w,
    h,
    x: clamp(el.x, 0, FLOOR_W - w),
    y: clamp(el.y, 0, FLOOR_H - h)
  }
}

function cleanElement(raw: unknown, index: number): FloorElement | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  const isTable = o.kind === 'table'
  if (!isTable && !isDecor(o.kind)) return null
  if (isTable && (typeof o.tableId !== 'string' || !o.tableId)) return null
  const shape: TableShape | undefined = isTable ? (isShape(o.shape) ? o.shape : 'square') : undefined
  const size = shape ? SHAPE_DEFAULTS[shape] : DECOR_DEFAULTS[o.kind as DecorKind]
  return clampToFloor({
    id: typeof o.id === 'string' && o.id ? o.id : `el-${index}`,
    kind: isTable ? 'table' : (o.kind as DecorKind),
    ...(isTable ? { tableId: o.tableId as string, shape } : {}),
    x: isNum(o.x) ? o.x : 0,
    y: isNum(o.y) ? o.y : 0,
    w: isNum(o.w) ? o.w : size.w,
    h: isNum(o.h) ? o.h : size.h,
    r: normalizeRotation(o.r),
    ...(typeof o.label === 'string' && o.label.trim() ? { label: o.label.slice(0, 60) } : {})
  })
}

/** Reads a stored plan. Never throws: unusable data is an empty plan, broken elements are dropped. */
export function parseLayout(text: string | null | undefined): Layout {
  if (!text) return { elements: [] }
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return { elements: [] }
  }
  const list = Array.isArray((data as { elements?: unknown })?.elements) ? (data as { elements: unknown[] }).elements : []
  const ids = new Set<string>()
  const tables = new Set<string>()
  const elements: FloorElement[] = []
  list.slice(0, MAX_ELEMENTS).forEach((raw, i) => {
    const el = cleanElement(raw, i)
    if (!el || ids.has(el.id)) return
    if (el.tableId) {
      if (tables.has(el.tableId)) return
      tables.add(el.tableId)
    }
    ids.add(el.id)
    elements.push(el)
  })
  return { elements }
}

export const hasPlan = (text: string | null | undefined) => parseLayout(text).elements.length > 0

const shapeForSeats = (seats: number): TableShape => (seats <= 1 ? 'stool' : seats <= 4 ? 'square' : 'rect')

const overlaps = (a: Box, b: Box, gap = 0) => a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap

function freeSpot(elements: readonly FloorElement[], w: number, h: number) {
  for (let y = GRID; y + h <= FLOOR_H; y += GRID) {
    for (let x = GRID; x + w <= FLOOR_W; x += GRID) {
      if (!elements.some((el) => overlaps({ x, y, w, h }, el, GRID))) return { x, y }
    }
  }
  return { x: GRID, y: GRID }
}

/**
 * The plan as the floor shows it: tables that no longer exist are dropped, tables without a place yet get a free
 * spot (so no table is ever hidden), zones are drawn under everything and tables on top.
 */
export function floorFor(layout: Layout, tables: readonly { id: string; seats?: number | null }[]): FloorElement[] {
  const ids = new Set(tables.map((t) => t.id))
  const elements = layout.elements.filter((el) => el.kind !== 'table' || ids.has(el.tableId ?? ''))
  const placed = new Set(elements.map((el) => el.tableId).filter(Boolean))
  for (const table of tables) {
    if (placed.has(table.id)) continue
    const shape = shapeForSeats(table.seats ?? 1)
    const { w, h } = SHAPE_DEFAULTS[shape]
    const at = freeSpot(elements, w, h)
    elements.push({
      id: `auto-${table.id}`,
      kind: 'table',
      tableId: table.id,
      shape,
      ...at,
      w,
      h,
      r: 0
    })
  }
  const rank = (el: FloorElement) => (el.kind === 'zone' ? 0 : el.kind === 'table' ? 2 : 1)
  return [...elements].sort((a, b) => rank(a) - rank(b))
}

/** The part of the floor that is used (with a margin), so a phone shows the room, not the empty canvas around it. */
export function contentBox(elements: readonly FloorElement[], margin = GRID * 2): Box {
  if (elements.length === 0) return { x: 0, y: 0, w: FLOOR_W, h: FLOOR_H }
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const el of elements) {
    // A rotated element reaches as far as its diagonal from the centre.
    const reach = el.r % 180 === 0 ? { x: el.w / 2, y: el.h / 2 } : el.r % 90 === 0 ? { x: el.h / 2, y: el.w / 2 } : { x: Math.hypot(el.w, el.h) / 2, y: Math.hypot(el.w, el.h) / 2 }
    const cx = el.x + el.w / 2
    const cy = el.y + el.h / 2
    minX = Math.min(minX, cx - reach.x)
    minY = Math.min(minY, cy - reach.y)
    maxX = Math.max(maxX, cx + reach.x)
    maxY = Math.max(maxY, cy + reach.y)
  }
  const x = Math.max(0, minX - margin)
  const y = Math.max(0, minY - margin)
  return {
    x,
    y,
    w: Math.min(FLOOR_W, maxX + margin) - x,
    h: Math.min(FLOOR_H, maxY + margin) - y
  }
}

/**
 * How big to draw the plan on a screen `width` wide: the used part fits the width, but never so small that a table
 * cannot be tapped (then the plan scrolls sideways).
 */
export const planScale = (box: Box, width: number, minScale = 0.6) => Math.max(minScale, width / box.w)

/** Where the chairs go around a table, in the table's own box (same layout as the desktop plan). */
export function chairPositions(shape: TableShape, w: number, h: number, seats: number | null | undefined) {
  const n = clamp(Math.round(seats ?? 0), 0, 12)
  if (n === 0 || shape === 'stool') return []
  const c = 14
  const out = 6
  if (shape === 'round' || shape === 'oval') {
    return Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2 - Math.PI / 2
      return {
        x: w / 2 + Math.cos(a) * (w / 2 + out) - c / 2,
        y: h / 2 + Math.sin(a) * (h / 2 + out) - c / 2,
        size: c
      }
    })
  }
  if (shape === 'booth')
    return Array.from({ length: n }, (_, i) => ({
      x: ((i + 0.5) / n) * w - c / 2,
      y: h + out - c / 2,
      size: c
    }))
  const top = Math.ceil(n / 2)
  if (n > 4 || shape === 'rect' || n <= 2) {
    const bottom = n - top
    return [
      ...Array.from({ length: top }, (_, i) => ({
        x: ((i + 0.5) / top) * w - c / 2,
        y: -out - c / 2,
        size: c
      })),
      ...Array.from({ length: bottom }, (_, i) => ({
        x: ((i + 0.5) / bottom) * w - c / 2,
        y: h + out - c / 2,
        size: c
      }))
    ]
  }
  const spots = [
    { x: w / 2 - c / 2, y: -out - c / 2 },
    { x: w / 2 - c / 2, y: h + out - c / 2 },
    { x: -out - c / 2, y: h / 2 - c / 2 },
    { x: w + out - c / 2, y: h / 2 - c / 2 }
  ]
  return spots.slice(0, n).map((p) => ({ ...p, size: c }))
}
