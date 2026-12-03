import * as SQLite from 'expo-sqlite'
import type { SqlDb } from './sqlDb.ts'
import { migrate } from './schema.ts'
import { createMetaRepository } from './repositories.ts'

const DATABASE_NAME = 'mmpos-mobile.db'

function adapt(db: SQLite.SQLiteDatabase): SqlDb {
  type Params = SQLite.SQLiteBindParams
  return {
    execAsync: (sql) => db.execAsync(sql),
    runAsync: async (sql, params = []) => {
      await db.runAsync(sql, params as Params)
    },
    getFirstAsync: (sql, params = []) => db.getFirstAsync(sql, params as Params),
    getAllAsync: (sql, params = []) => db.getAllAsync(sql, params as Params)
  }
}

let opening: Promise<{ db: SqlDb; meta: ReturnType<typeof createMetaRepository> }> | null = null

/** Opens (once) the local database and applies migrations. */
export function getLocalDb() {
  opening ??= (async () => {
    const native = await SQLite.openDatabaseAsync(DATABASE_NAME)
    const db = adapt(native)
    await migrate(db)
    return { db, meta: createMetaRepository(db) }
  })()
  return opening
}
