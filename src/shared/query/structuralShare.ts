const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && Object.getPrototypeOf(value) === Object.prototype

/**
 * Structural sharing (as in TanStack Query): returns `next`, but every part of it that is deeply equal to the same
 * part of `prev` is replaced by prev's object. A refresh that brings back the same answer therefore returns `prev`
 * itself, and a refresh that changes one order keeps every other order's object, so memoized rows don't redraw.
 */
export function replaceEqualDeep<T>(prev: unknown, next: T): T {
  if (prev === next) return next
  const bothArrays = Array.isArray(prev) && Array.isArray(next)
  if (!bothArrays && !(isPlainObject(prev) && isPlainObject(next))) return next

  const prevItems = prev as Record<string, unknown> | unknown[]
  const nextItems = next as Record<string, unknown> | unknown[]
  const prevKeys = bothArrays ? null : Object.keys(prevItems)
  const nextKeys = bothArrays ? null : Object.keys(nextItems)
  const prevSize = bothArrays ? (prevItems as unknown[]).length : prevKeys!.length
  const nextSize = bothArrays ? (nextItems as unknown[]).length : nextKeys!.length

  const copy: Record<string, unknown> | unknown[] = bothArrays ? [] : {}
  let same = 0
  const keys = bothArrays ? Array.from({ length: nextSize }, (_, i) => i) : nextKeys!
  for (const key of keys) {
    const a = (prevItems as Record<string | number, unknown>)[key]
    const b = (nextItems as Record<string | number, unknown>)[key]
    const shared = replaceEqualDeep(a, b)
    ;(copy as Record<string | number, unknown>)[key] = shared
    const existed = bothArrays ? (key as number) < prevSize : Object.prototype.hasOwnProperty.call(prevItems, key)
    if (existed && shared === a) same += 1
  }
  return (prevSize === nextSize && same === prevSize ? prev : copy) as T
}
