import { z } from 'zod'

/**
 * Tolerant building blocks for the main device's answers. The Electron POS stores
 * booleans as 0/1, leaves optional numbers null and may omit fields on older
 * versions, so every field is coerced to a safe default at the boundary and the
 * rest of the app only ever sees clean values (docs/lan-api.md).
 */
export const num = z
  .union([z.number(), z.string()])
  .nullish()
  .transform((value) => {
    const n = Number(value ?? 0)
    return Number.isFinite(n) ? n : 0
  })

export const nullableNum = z
  .union([z.number(), z.string()])
  .nullish()
  .transform((value) => {
    if (value === null || value === undefined || value === '') return null
    const n = Number(value)
    return Number.isFinite(n) ? n : null
  })

export const flag = z
  .union([z.boolean(), z.number(), z.string()])
  .nullish()
  .transform((value) => value === true || value === 1 || value === '1' || value === 'true')

export const str = z
  .string()
  .nullish()
  .transform((value) => value ?? '')

export const optStr = z
  .string()
  .nullish()
  .transform((value) => (value ? value : null))

/** An array that tolerates null/absent (older mains omit empty lists). */
export const list = <T extends z.ZodTypeAny>(item: T) =>
  z
    .array(item)
    .nullish()
    .transform((value) => value ?? [])

/** Paged envelope used by report:getOrders / getProducts / shift:getHistory / item:getPage. */
export const page = <T extends z.ZodTypeAny>(item: T) =>
  z.object({
    items: list(item),
    total: num,
    page: num,
    pageSize: num,
    totalPages: num
  })
