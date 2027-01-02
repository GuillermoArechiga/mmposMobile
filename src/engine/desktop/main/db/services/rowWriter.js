// COPY of mmPosApp/src/main/db/services/rowWriter.js (npm run engine). Do not edit here.
import { db } from '../../../../platform/database.js'

/**
 * Saves whole rows of one table: a new row is added, a known one is replaced. `toRow` turns what is saved into the
 * columns of the table. `keep` are the columns a known row never changes, and `merge` those that change another way
 * than taking the new value (its SQL).
 */
export function rowWriter(table, toRow, { keep = ['id', 'createdAt'], merge = {} } = {}) {
  const statementFor = (row) => {
    const columns = Object.keys(row)
    const changes = columns
      .filter((column) => !keep.includes(column))
      .map((column) => `${column} = ${merge[column] ?? `excluded.${column}`}`)
    return `INSERT INTO ${table} (${columns.join(', ')})
      VALUES (${columns.map(() => '?').join(', ')})
      ON CONFLICT(id) DO UPDATE SET ${changes.join(', ')}`
  }

  return {
    save(input) {
      const row = toRow(input)
      return db.run(statementFor(row), Object.values(row))
    },

    saveAll(list = []) {
      if (!list.length) return
      const rows = list.map(toRow)
      const statement = db.prepare(statementFor(rows[0]))
      return db.transaction(() => {
        for (const row of rows) statement.run(Object.values(row))
      })()
    }
  }
}
