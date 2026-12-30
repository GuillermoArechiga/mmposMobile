// COPY of mmPosApp/src/main/db/services/category.service.js (npm run engine). Do not edit here.
import { db } from '../../../../platform/database.js'
import { now, toDbBool, nextVersion, addToOutbox, newId } from './serviceUtils.js'

function toSyncPayload(category) {
  return {
    id: category.id,
    name: category.name,
    isActive: Boolean(category.isActive),
    version: Number(category.version ?? 1),
    deviceId: category.deviceId ?? null,
    deletedAt: category.deletedAt ?? null,
    createdAt: category.createdAt,
    updatedAt: category.updatedAt
  }
}

export class CategoryService {
  async getAll() {
    return db.all(`
      SELECT *
      FROM category
      WHERE deletedAt IS NULL
        AND isActive = 1
      ORDER BY createdAt ASC
    `)
  }

  async getById(id) {
    if (!id) throw new Error('Category ID is required')
    return db.get(`SELECT * FROM category WHERE id = ? LIMIT 1`, [id])
  }

  upsert(category) {
    return db.run(
      `
      INSERT INTO category (
        id, name, isActive,
        version, deviceId, deletedAt,
        createdAt, updatedAt
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        isActive = excluded.isActive,
        version = excluded.version,
        deviceId = excluded.deviceId,
        deletedAt = excluded.deletedAt,
        updatedAt = excluded.updatedAt
    `,
      [
        category.id,
        category.name,
        toDbBool(category.isActive, 1),
        Number(category.version ?? 1),
        category.deviceId ?? null,
        category.deletedAt ?? null,
        category.createdAt ?? now(),
        category.updatedAt ?? now()
      ]
    )
  }

  bulkUpsert(list = []) {
    if (!list.length) return

    const stmt = db.prepare(`
      INSERT INTO category (
        id, name, isActive,
        version, deviceId, deletedAt,
        createdAt, updatedAt
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        isActive = excluded.isActive,
        version = excluded.version,
        deviceId = excluded.deviceId,
        deletedAt = excluded.deletedAt,
        updatedAt = excluded.updatedAt
    `)

    const tx = db.transaction((items) => {
      for (const item of items) {
        stmt.run([
          item.id,
          item.name,
          toDbBool(item.isActive, 1),
          Number(item.version ?? 1),
          item.deviceId ?? null,
          item.deletedAt ?? null,
          item.createdAt ?? now(),
          item.updatedAt ?? now()
        ])
      }
    })

    return tx(list)
  }

  async create(input) {
    const name = input?.name?.trim()
    if (!name) throw new Error('Category name is required')

    const existing = db.get(
      `SELECT id, isActive FROM category WHERE LOWER(name)=LOWER(?) AND deletedAt IS NULL LIMIT 1`,
      [name]
    )

    // Deleting a category only turns it off, and it leaves the list: making it again brings it back.
    if (existing && !existing.isActive) {
      return this.update({ id: existing.id, name, isActive: true })
    }

    if (existing) throw new Error('Category already exists')

    const category = {
      id: newId(),
      name,
      isActive: 1,
      version: 1,
      deviceId: null,
      deletedAt: null,
      createdAt: now(),
      updatedAt: now()
    }

    const tx = db.transaction(() => {
      this.upsert(category)
      addToOutbox('category', 'CREATE', toSyncPayload(category))
    })

    tx()

    return category
  }

  async update(input) {
    if (!input?.id) throw new Error('Category ID is required')

    const existing = await this.getById(input.id)
    if (!existing || existing.deletedAt) {
      throw new Error('Category not found')
    }

    const name = input.name?.trim()

    if (name) {
      const duplicate = db.get(
        `
        SELECT id FROM category
        WHERE LOWER(name)=LOWER(?) AND id != ? AND deletedAt IS NULL
        LIMIT 1
        `,
        [name, input.id]
      )

      if (duplicate) throw new Error('Category already exists')
    }

    const updated = {
      ...existing,
      name: name ?? existing.name,
      isActive: input.isActive !== undefined ? Boolean(input.isActive) : Boolean(existing.isActive),
      version: nextVersion(existing.version),
      updatedAt: now(),
      deviceId: existing.deviceId ?? null
    }

    const tx = db.transaction(() => {
      this.upsert(updated)
      addToOutbox('category', 'UPDATE', toSyncPayload(updated))
    })

    tx()

    return updated
  }

  async delete(id) {
    if (!id) throw new Error('Category ID is required')

    const existing = await this.getById(id)
    if (!existing || existing.deletedAt) {
      throw new Error('Category not found')
    }

    const updated = {
      ...existing,
      deletedAt: now(),
      isActive: 0,
      version: nextVersion(existing.version),
      updatedAt: now(),
      deviceId: existing.deviceId ?? null
    }

    const tx = db.transaction(() => {
      this.upsert(updated)
      addToOutbox('category', 'DELETE', toSyncPayload(updated))
    })

    tx()

    return true
  }

  async toggle({ id, enabled }) {
    if (!id) throw new Error('Category ID is required')

    const existing = await this.getById(id)
    if (!existing || existing.deletedAt) {
      throw new Error('Category not found')
    }

    const updated = {
      ...existing,
      isActive: enabled ? 1 : 0,
      version: nextVersion(existing.version),
      updatedAt: now(),
      deviceId: existing.deviceId ?? null
    }

    const tx = db.transaction(() => {
      this.upsert(updated)
      addToOutbox('category', 'UPDATE', toSyncPayload(updated))
    })

    tx()

    return updated
  }

  getUpdatedSince(since) {
    return db.all(
      `
      SELECT *
      FROM category
      WHERE updatedAt > ?
      ORDER BY updatedAt ASC
    `,
      [since]
    )
  }
}
