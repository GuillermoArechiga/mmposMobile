import type { SqlDb } from './sqlDb.ts'

/** Small key/value settings (language choice, selected location...). Not secrets. */
export function createMetaRepository(db: SqlDb) {
  return {
    async get(key: string): Promise<string | null> {
      const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM meta WHERE key = ?', [key])
      return row?.value ?? null
    },
    async set(key: string, value: string): Promise<void> {
      await db.runAsync(
        'INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
        [key, value]
      )
    },
    async delete(key: string): Promise<void> {
      await db.runAsync('DELETE FROM meta WHERE key = ?', [key])
    }
  }
}
export type MetaRepository = ReturnType<typeof createMetaRepository>
