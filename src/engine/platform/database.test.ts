/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { db } from './database.js'
import { setPlatform } from './platform.js'

const sqlite = new DatabaseSync(':memory:')
setPlatform({
  sqlite: {
    exec: (sql: string) => sqlite.exec(sql),
    run: (sql: string, p: never[]) => sqlite.prepare(sql).run(...p),
    get: (sql: string, p: never[]) => sqlite.prepare(sql).get(...p) ?? null,
    all: (sql: string, p: never[]) => sqlite.prepare(sql).all(...p)
  }
})
db.exec('CREATE TABLE t (n INTEGER)')
const add = (n: number) => db.run('INSERT INTO t VALUES (?)', [n])
const all = () => db.all('SELECT n FROM t ORDER BY n').map((r: { n: number }) => r.n)

test('a transaction saves all or nothing, and an inner failure that is handled only undoes the inner part', () => {
  assert.throws(() =>
    db.transaction(() => {
      add(1)
      throw new Error('x')
    })()
  )
  assert.deepEqual(all(), [])
  db.transaction(() => {
    add(1)
    assert.throws(() =>
      db.transaction(() => {
        add(2)
        throw new Error('x')
      })()
    )
    db.transaction(add)(3)
  })()
  assert.deepEqual(all(), [1, 3])
})

test('async work cannot be a transaction: it would save before the work is done', () => {
  assert.throws(() => db.transaction(async () => add(9))(), TypeError)
  assert.deepEqual(all(), [1, 3])
})

test('like better-sqlite3: no row is undefined, and values go one by one or as a list', () => {
  assert.equal(db.get('SELECT n FROM t WHERE n = ?', [99]), undefined)
  assert.equal(db.prepare('SELECT n FROM t WHERE n = ?').get(3).n, 3)
  assert.equal(db.prepare('SELECT n FROM t WHERE n = ?').get([3]).n, 3)
  assert.equal(db.prepare('SELECT ? AS v').get(null).v, null)
})
