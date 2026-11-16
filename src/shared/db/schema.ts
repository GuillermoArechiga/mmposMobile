import type { SqlDb } from './sqlDb.ts'

/**
 * Ordered, append-only migrations: index + 1 is the schema version stored in
 * PRAGMA user_version. Never edit a released entry; add a new one.
 */
export const MIGRATIONS: string[] = [
  `CREATE TABLE meta (
     key TEXT PRIMARY KEY NOT NULL,
     value TEXT NOT NULL
   );`
]

export async function migrate(db: SqlDb): Promise<number> {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version')
  const current = row?.user_version ?? 0
  // A database written by a newer app version is left alone, never downgraded.
  if (current > MIGRATIONS.length) return current
  for (let version = current + 1; version <= MIGRATIONS.length; version++) {
    await db.execAsync(`BEGIN; ${MIGRATIONS[version - 1]} PRAGMA user_version = ${version}; COMMIT;`)
  }
  return MIGRATIONS.length
}
