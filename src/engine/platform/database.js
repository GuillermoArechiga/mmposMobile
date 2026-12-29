/**
 * The desktop's `db` (better-sqlite3) over any synchronous SQLite connection:
 *   { exec(sql), run(sql, params), get(sql, params), all(sql, params) }
 */
import { platform } from './platform.js'

const sqlite = () => platform().sqlite

// better-sqlite3 takes values one by one, or a single array / object of them.
const bound = (args) => (args.length === 1 && args[0] !== null && typeof args[0] === 'object' ? args[0] : args)

let depth = 0

/** Runs `fn` so that all of it is saved or none of it; inside another one, it is a savepoint of it. */
function transaction(fn) {
  return (...args) => {
    const point = depth > 0 ? `engine_${depth}` : null
    sqlite().exec(point ? `SAVEPOINT ${point}` : 'BEGIN')
    depth++
    try {
      const result = fn(...args)
      if (typeof result?.then === 'function') throw new TypeError('Transaction function cannot return a promise')
      sqlite().exec(point ? `RELEASE ${point}` : 'COMMIT')
      return result
    } catch (err) {
      try {
        sqlite().exec(point ? `ROLLBACK TO ${point}; RELEASE ${point}` : 'ROLLBACK')
      } catch {
        // SQLite already rolled it back itself (e.g. disk full): the first error is the one that matters
      }
      throw err
    } finally {
      depth--
    }
  }
}

export const db = {
  exec: (sql) => sqlite().exec(sql),
  all: (sql, params = []) => sqlite().all(sql, params),
  get: (sql, params = []) => sqlite().get(sql, params) ?? undefined,
  run: (sql, params = []) => sqlite().run(sql, params),
  prepare: (sql) => ({
    all: (...args) => sqlite().all(sql, bound(args)),
    get: (...args) => sqlite().get(sql, bound(args)) ?? undefined,
    run: (...args) => sqlite().run(sql, bound(args))
  }),
  transaction
}
