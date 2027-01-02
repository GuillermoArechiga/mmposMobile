// COPY of mmPosApp/src/main/db/services/location.service.js (npm run engine). Do not edit here.
import { db } from '../../../../platform/database.js'
import { now, toDbBool, nextVersion, addToOutbox, newId } from './serviceUtils.js'
import { rowWriter } from './rowWriter.js'

const toRow = (location) => ({
  id: location.id,
  name: location.name,
  code: location.code ?? null,
  isActive: toDbBool(location.isActive),
  address: location.address ?? null,
  city: location.city ?? null,
  state: location.state ?? null,
  zipCode: location.zipCode ?? null,
  country: location.country ?? null,
  phone: location.phone ?? null,
  latitude: location.latitude ?? null,
  longitude: location.longitude ?? null,
  timezone: location.timezone ?? null,
  version: location.version ?? 1,
  deviceId: location.deviceId ?? null,
  deletedAt: location.deletedAt ?? null,
  createdAt: location.createdAt,
  updatedAt: location.updatedAt
})

const locationRows = rowWriter('location', toRow)

const toSyncPayload = (location) => ({ ...toRow(location), isActive: Boolean(location.isActive) })

export class LocationService {
  async getAll({ activeOnly = false } = {}) {
    return db.all(
      `
      SELECT *
      FROM location
      WHERE deletedAt IS NULL
        ${activeOnly ? 'AND isActive = 1' : ''}
      ORDER BY createdAt DESC
    `
    )
  }

  async getById(id) {
    return db.get(
      `
      SELECT *
      FROM location
      WHERE id = ?
      LIMIT 1
    `,
      [id]
    )
  }

  getFirstAvailable() {
    return db.get(`SELECT * FROM location WHERE deletedAt IS NULL LIMIT 1`)
  }

  // A specific locationId that isn't found locally must never be silently
  // swapped for an arbitrary other location (e.g. this device's real
  // location just hasn't finished syncing down yet) — that would open a
  // shift/create a table at the wrong location without the operator
  // knowing. Only fall back to "any available location" when no id was
  // requested at all.
  resolveRequiredId(
    locationId,
    { missingMessage = 'No location found. Please sync locations first.' } = {}
  ) {
    if (locationId) {
      // A soft-deleted location is as good as missing — sales must never be
      // attributed to a location an admin has removed.
      const existing = db.get(
        `SELECT id FROM location WHERE id = ? AND deletedAt IS NULL LIMIT 1`,
        [locationId]
      )
      if (existing) return locationId
      throw new Error(
        'This location was not found locally. Please sync and try again, or contact an administrator.'
      )
    }

    const fallback = this.getFirstAvailable()
    if (!fallback) throw new Error(missingMessage)
    return fallback.id
  }

  async upsert(location) {
    return locationRows.save(location)
  }

  async createLocal(input) {
    const name = input?.name?.trim()
    if (!name) throw new Error('Location name is required')

    const duplicate = db.get(
      `
      SELECT id
      FROM location
      WHERE LOWER(name) = LOWER(?)
        AND deletedAt IS NULL
      LIMIT 1
      `,
      [name]
    )

    if (duplicate) throw new Error('Location already exists')

    const ts = now()
    const location = {
      id: input.id ?? newId(),
      name,
      code: input.code?.trim() || null,
      isActive: input.isActive !== undefined ? toDbBool(input.isActive) : 1,
      address: input.address?.trim() || null,
      city: input.city?.trim() || null,
      state: input.state?.trim() || null,
      zipCode: input.zipCode?.trim() || null,
      country: input.country?.trim() || null,
      phone: input.phone?.trim() || null,
      latitude: input.latitude ?? null,
      longitude: input.longitude ?? null,
      timezone: input.timezone?.trim() || null,
      version: 1,
      deviceId: input.deviceId ?? null,
      deletedAt: null,
      createdAt: ts,
      updatedAt: ts
    }

    const tx = db.transaction(() => {
      this.upsert(location)
      addToOutbox('location', 'CREATE', toSyncPayload(location))
    })

    tx()

    return location
  }

  bulkUpsert(list = []) {
    return locationRows.saveAll(list)
  }

  async updateLocal(input) {
    const existing = await this.getById(input.id)
    if (!existing) throw new Error('Location not found')

    const updatedAt = now()
    const version = input.version ?? nextVersion(existing.version)

    await db.run(
      `
      UPDATE location
      SET
        name = COALESCE(?, name),
        code = COALESCE(?, code),
        isActive = COALESCE(?, isActive),
        address = COALESCE(?, address),
        city = COALESCE(?, city),
        state = COALESCE(?, state),
        zipCode = COALESCE(?, zipCode),
        country = COALESCE(?, country),
        phone = COALESCE(?, phone),
        latitude = COALESCE(?, latitude),
        longitude = COALESCE(?, longitude),
        timezone = COALESCE(?, timezone),
        version = ?,
        updatedAt = ?
      WHERE id = ?
    `,
      [
        input.name ?? null,
        input.code ?? null,
        input.isActive !== undefined ? toDbBool(input.isActive) : null,
        input.address ?? null,
        input.city ?? null,
        input.state ?? null,
        input.zipCode ?? null,
        input.country ?? null,
        input.phone ?? null,
        input.latitude ?? null,
        input.longitude ?? null,
        input.timezone ?? null,
        version,
        updatedAt,
        input.id
      ]
    )

    const updated = await this.getById(input.id)
    addToOutbox('location', 'UPDATE', toSyncPayload(updated))
    return updated
  }

  async toggleLocal({ id, enabled }) {
    const existing = await this.getById(id)
    if (!existing) throw new Error('Location not found')

    await db.run(`UPDATE location SET isActive = ?, version = ?, updatedAt = ? WHERE id = ?`, [
      enabled ? 1 : 0,
      nextVersion(existing.version),
      now(),
      id
    ])

    const toggled = await this.getById(id)
    addToOutbox('location', 'UPDATE', toSyncPayload(toggled))
    return toggled
  }

  getUpdatedSince(since) {
    return db.all(
      `
      SELECT *
      FROM location
      WHERE updatedAt > ?
      ORDER BY updatedAt ASC
    `,
      [since]
    )
  }
}
