/**
 * The few SQLite operations the app uses, with positional array params.
 * expo-sqlite implements it in production (database.ts); tests use node:sqlite.
 */
export type SqlDb = {
  execAsync: (sql: string) => Promise<void>
  runAsync: (sql: string, params?: unknown[]) => Promise<void>
  getFirstAsync: <T>(sql: string, params?: unknown[]) => Promise<T | null>
  getAllAsync: <T>(sql: string, params?: unknown[]) => Promise<T[]>
}
