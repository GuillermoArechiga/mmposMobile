// COPY of mmPosApp/src/main/db/services/maintenance/tables.js (npm run engine). Do not edit here.
import { db } from '../../../../../platform/database.js'
import { now } from '../serviceUtils.js'

export const tableExists = (name) =>
  Boolean(db.get(`SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?`, [name]))

/** The names of the columns of a table; none when it does not exist. */
export const columnsOf = (table) => db.all(`PRAGMA table_info("${table}")`).map((col) => col.name)

/** The CREATE TABLE statement a table was made with. */
export const definitionOf = (table) =>
  db.get(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?`, [table])?.sql ?? ''

/**
 * Adds the columns (`{ name: type }`) a table does not have yet. Answers the ones it added. A table that does not exist
 * is left for schema.sql to create.
 */
export function addColumns(table, columns) {
  const current = columnsOf(table)
  if (!current.length) return []
  const added = Object.keys(columns).filter((name) => !current.includes(name))
  for (const name of added) {
    db.exec(`ALTER TABLE "${table}" ADD COLUMN ${name} ${columns[name]}`)
    console.log(`✅ Migration: added ${name} column to ${table}`)
  }
  return added
}

/**
 * Makes a table again with another definition, keeping its rows: SQLite cannot change a constraint in place. Every
 * column that both the old and the new table have is copied, so a column added later only has to be in `create`.
 *
 * @param {string} table
 * @param {object} change
 * @param {string} change.why what the log says
 * @param {string} change.create the whole CREATE TABLE statement, under the table's own name
 * @param {string} [change.indexes] statements that make its indexes again (they go away with the old table)
 * @param {Record<string, string>} [change.values] columns that are not copied as they are: the SQL to read them with
 */
export function rebuildTable(table, { why, create, indexes = '', values = {} }) {
  const old = `_${table}_before`
  db.exec('PRAGMA foreign_keys = OFF')
  // Without this, SQLite 3.26+ also rewrites the foreign keys of the OTHER tables when this one is renamed. They would
  // point at the old copy, which is dropped below.
  db.exec('PRAGMA legacy_alter_table = ON')
  try {
    db.exec(`BEGIN TRANSACTION; ALTER TABLE "${table}" RENAME TO "${old}";`)
    db.exec(create)
    const wanted = columnsOf(table)
    const kept = columnsOf(old).filter((name) => wanted.includes(name))
    const into = kept.map((name) => `"${name}"`).join(', ')
    const from = kept.map((name) => values[name] ?? `"${name}"`).join(', ')
    db.exec(`INSERT INTO "${table}" (${into}) SELECT ${from} FROM "${old}"; DROP TABLE "${old}";`)
    if (indexes) db.exec(indexes)
    db.exec('COMMIT')
    console.log(`✅ Migration: ${why}`)
  } catch (err) {
    try {
      db.exec('ROLLBACK')
    } catch {
      // Nothing was open: the error that matters is the one below.
    }
    console.error(`❌ Migration failed (${why}):`, err.message)
    throw err
  } finally {
    db.exec('PRAGMA legacy_alter_table = OFF')
    db.exec('PRAGMA foreign_keys = ON')
  }
}

/** Runs `job` the first time this install starts with it, and never again. */
export function oncePerInstall(flag, job) {
  if (db.get(`SELECT value FROM app_config WHERE key = ? LIMIT 1`, [flag])?.value === '1') return
  job()
  db.run(
    `INSERT INTO app_config (key, value, updatedAt) VALUES (?, '1', ?)
     ON CONFLICT(key) DO UPDATE SET value = '1', updatedAt = excluded.updatedAt`,
    [flag, now()]
  )
}
