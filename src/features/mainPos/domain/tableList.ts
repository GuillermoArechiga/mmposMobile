import type { MainArea, MainTable } from '../schemas.ts'

export const NO_AREA = 'none'
export const MAX_SEATS = 30

const collator = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: 'base'
})
const placeOf = (row: { position: number | null }) => (row.position && row.position > 0 ? row.position : Infinity)
/** The order the restaurant chose; what it has not arranged goes after, by name ("Mesa 2" before "Mesa 10"). */
export function inOrder<T extends { name: string; position: number | null }>(rows: readonly T[]): T[] {
  return [...rows].sort((a, b) => {
    const [first, second] = [placeOf(a), placeOf(b)]
    return first === second ? collator.compare(a.name, b.name) : first - second
  })
}

/** `ids` with `id` one place back (-1) or forward (1). */
export function moveBy(ids: readonly string[], id: string, delta: -1 | 1): string[] {
  const from = ids.indexOf(id)
  const to = from + delta
  if (from < 0 || to < 0 || to >= ids.length) return [...ids]
  const moved = [...ids]
  ;[moved[from], moved[to]] = [moved[to], moved[from]]
  return moved
}

export type TableGroup = {
  id: string
  name: string | null
  active: MainTable[]
  inactive: MainTable[]
}
/** Every area with its tables, the ones taken off the POS last; tables without an area only when there are some. */
export function tableGroups(tables: readonly MainTable[], areas: readonly MainArea[]): TableGroup[] {
  const live = tables.filter((table) => !table.deletedAt)
  const known = new Set(areas.map((area) => area.id))
  const group = (id: string, name: string | null, rows: MainTable[]) => ({
    id,
    name,
    active: inOrder(rows.filter((t) => t.isActive)),
    inactive: inOrder(rows.filter((t) => !t.isActive))
  })
  const loose = live.filter((table) => !table.areaId || !known.has(table.areaId))
  return [
    ...inOrder(areas).map((area) =>
      group(
        area.id,
        area.name,
        live.filter((table) => table.areaId === area.id)
      )
    ),
    ...(loose.length ? [group(NO_AREA, null, loose)] : [])
  ]
}

/** "Mesa 7" after "Mesa 6". */
export function nextTableName(prefix: string, tables: readonly { name: string }[]): string {
  const start = `${prefix.toLowerCase()} `
  const numbers = tables
    .map(({ name }) => name.trim().toLowerCase())
    .filter((name) => name.startsWith(start) && /^\d+$/.test(name.slice(start.length).trim()))
    .map((name) => Number(name.slice(start.length)))
  return `${prefix} ${Math.max(0, ...numbers) + 1}`
}
