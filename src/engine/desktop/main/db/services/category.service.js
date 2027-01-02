// COPY of mmPosApp/src/main/db/services/category.service.js (npm run engine). Do not edit here.
import { db } from '../../../../platform/database.js'
import { now, toDbBool, nextVersion, addToOutbox, newId } from './serviceUtils.js'
import { rowWriter } from './rowWriter.js'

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

/** A category with some of its data changed, as its next version. */
const changed = (existing, data) => ({
  ...existing,
  ...data,
  version: nextVersion(existing.version),
  updatedAt: now(),
  deviceId: existing.deviceId ?? null
})

const categoryRows = rowWriter('category', (category) => ({
  id: category.id,
  name: category.name,
  isActive: toDbBool(category.isActive, 1),
  version: Number(category.version ?? 1),
  deviceId: category.deviceId ?? null,
  deletedAt: category.deletedAt ?? null,
  createdAt: category.createdAt ?? now(),
  updatedAt: category.updatedAt ?? now()
}))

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
    return categoryRows.save(category)
  }

  bulkUpsert(list = []) {
    return categoryRows.saveAll(list)
  }

  /** The category that can still be changed, or an error. */
  async _existing(id) {
    if (!id) throw new Error('Category ID is required')

    const existing = await this.getById(id)
    if (!existing || existing.deletedAt) throw new Error('Category not found')
    return existing
  }

  /** Keeps the category here and queues it for the server, both or neither. */
  _save(action, category) {
    db.transaction(() => {
      this.upsert(category)
      addToOutbox('category', action, toSyncPayload(category))
    })()
    return category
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

    return this._save('CREATE', category)
  }

  async update(input) {
    const existing = await this._existing(input?.id)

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

    return this._save(
      'UPDATE',
      changed(existing, {
        name: name ?? existing.name,
        isActive:
          input.isActive !== undefined ? Boolean(input.isActive) : Boolean(existing.isActive)
      })
    )
  }

  async delete(id) {
    const existing = await this._existing(id)

    this._save(
      'DELETE',
      changed(existing, {
        deletedAt: now(),
        isActive: 0
      })
    )
    return true
  }

  async toggle({ id, enabled }) {
    const existing = await this._existing(id)

    return this._save(
      'UPDATE',
      changed(existing, {
        isActive: enabled ? 1 : 0
      })
    )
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
