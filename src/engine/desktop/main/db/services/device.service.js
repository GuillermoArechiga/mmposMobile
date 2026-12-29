// COPY of mmPosApp/src/main/db/services/device.service.js (npm run engine). Do not edit here.
import { db } from '../../../../platform/database.js'
import { now, toDbBool, nextVersion, addToOutbox } from './serviceUtils.js'
import { MainDeviceService, isMainRole, mainIdentity } from './mainDevice.service.js'
import {
  DEFAULT_DEVICE_TYPE,
  defaultDeviceName,
  isPlaceholderName,
  isPlaceholderType
} from '../../../shared/devicePlaceholders.js'

// Sync payloads for `device` must only ever carry the field(s) an action
// actually changed, plus id/version/updatedAt — never a full snapshot.
// The backend merges by presence (`input.x !== undefined`), so a full
// snapshot queued from this device's local cache could silently resurrect
// admin-controlled fields (e.g. isActive) that were changed remotely while
// this device was offline.
function toSyncPayload(device, fields) {
  return {
    id: device.id,
    ...Object.fromEntries(fields.map((f) => [f, device[f] ?? null])),
    version: Number(device.version ?? 1),
    updatedAt: device.updatedAt
  }
}

export class DeviceService {
  ensureSelf(deviceIdentifier) {
    const existing = db.get(
      `
      SELECT *
      FROM device
      WHERE deviceIdentifier = ? OR id = ?
      ORDER BY
        CASE WHEN id = deviceIdentifier THEN 0 ELSE 1 END,
        createdAt ASC
      LIMIT 1
      `,
      [deviceIdentifier, deviceIdentifier]
    )
    if (existing) return existing

    const timestamp = now()
    const device = {
      id: deviceIdentifier,
      businessId: null,
      locationId: null,
      name: `POS-${deviceIdentifier.slice(0, 6)}`,
      type: 'POS',
      posType: 'RETAIL',
      deviceIdentifier,
      isActive: 1,
      lastSeenAt: timestamp,
      createdAt: timestamp,
      updatedAt: timestamp
    }

    db.run(
      `
      INSERT INTO device (
        id, businessId, locationId,
        name, type, posType, deviceIdentifier,
        isActive, lastSeenAt,
        createdAt, updatedAt
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
      Object.values(device)
    )

    return device
  }

  enforceSingleDevice(deviceIdentifier = null) {
    const keep = deviceIdentifier
      ? db.get(
          `
          SELECT *
          FROM device
          WHERE deviceIdentifier = ? OR id = ?
          ORDER BY
            CASE WHEN id = deviceIdentifier THEN 0 ELSE 1 END,
            createdAt ASC
          LIMIT 1
          `,
          [deviceIdentifier, deviceIdentifier]
        )
      : this.getSelf()

    if (!keep?.id) return

    db.run(`DELETE FROM device WHERE id != ?`, [keep.id])
  }

  clearStaleLocationReferences() {
    db.run(`
      UPDATE device
      SET locationId = NULL, updatedAt = CURRENT_TIMESTAMP
      WHERE locationId IS NOT NULL
        AND NOT EXISTS (
          SELECT 1
          FROM location
          WHERE location.id = device.locationId
        )
    `)
  }

  getSelf() {
    const device = db
      .prepare(
        `
        SELECT *
        FROM device
        WHERE deletedAt IS NULL
        ORDER BY
          CASE WHEN id = deviceIdentifier THEN 0 ELSE 1 END,
          createdAt ASC
        LIMIT 1
      `
      )
      .get()

    if (!device) {
      throw new Error('Device not initialized (bootstrap missing)')
    }

    return device
  }

  upsert(device) {
    return db.run(
      `
      INSERT INTO device (
        id, businessId, locationId,
        name, type, posType, deviceIdentifier,
        isActive, lastSeenAt,
        version, deviceId, deletedAt,
        createdAt, updatedAt
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)

      ON CONFLICT(id) DO UPDATE SET
        businessId = excluded.businessId,
        locationId = excluded.locationId,
        name = excluded.name,
        type = excluded.type,
        posType = excluded.posType,
        isActive = excluded.isActive,
        lastSeenAt = excluded.lastSeenAt,
        version = excluded.version,
        deviceId = excluded.deviceId,
        deletedAt = excluded.deletedAt,
        updatedAt = excluded.updatedAt
      `,
      [
        device.id,
        device.businessId,
        device.locationId ?? null,
        device.name,
        device.type,
        device.posType ?? 'RETAIL',
        device.deviceIdentifier,
        toDbBool(device.isActive),
        device.lastSeenAt ?? null,
        device.version ?? 1,
        device.deviceId ?? null,
        device.deletedAt ?? null,
        device.createdAt,
        device.updatedAt
      ]
    )
  }

  /**
   * Repairs a device row that was overwritten with the backend's placeholders
   * ("Device <id>" / "UNKNOWN") by an older sync: restores the POS's own
   * defaults and queues the fix so the backend row is corrected too. A name
   * or type someone actually chose is never touched.
   */
  healPlaceholderIdentity() {
    const self = this.getSelf()
    if (!self) return null
    const identifier = self.deviceIdentifier ?? self.id

    const fixed = []
    const healed = { ...self }
    if (isPlaceholderType(self.type)) {
      healed.type = DEFAULT_DEVICE_TYPE
      fixed.push('type')
    }
    if (isPlaceholderName(self.name, identifier)) {
      healed.name = defaultDeviceName(identifier)
      fixed.push('name')
    }
    if (!fixed.length) return self

    healed.version = nextVersion(self.version)
    healed.updatedAt = now()
    this.upsert(healed)
    addToOutbox('device', 'UPDATE', toSyncPayload(healed, fixed))
    return healed
  }

  async updateSelf({ name, type, posType }) {
    const existing = this.getSelf()

    const updated = {
      ...existing,
      ...(name !== undefined && { name }),
      ...(type !== undefined && { type }),
      ...(posType !== undefined && { posType }),
      version: nextVersion(existing.version),
      updatedAt: now()
    }

    this.upsert(updated)

    const changedFields = [
      ...(name !== undefined ? ['name'] : []),
      ...(type !== undefined ? ['type'] : []),
      ...(posType !== undefined ? ['posType'] : [])
    ]
    if (changedFields.length) {
      addToOutbox('device', 'UPDATE', toSyncPayload(updated, changedFields))
    }

    return updated
  }

  // Switching a device away from a location with an OPEN shift orphans that
  // shift — it silently stops showing up anywhere on this device (tables,
  // orders, "close shift") until someone switches back or closes it from
  // wherever it's still visible. Block that by default; `force` lets an
  // admin proceed anyway after being warned by the UI.
  async setLocation(locationId, { force = false } = {}) {
    const existing = this.getSelf()

    if (!force && existing.locationId && existing.locationId !== locationId) {
      const openShift = db.get(
        `SELECT id FROM shift WHERE locationId = ? AND status = 'OPEN' AND deletedAt IS NULL LIMIT 1`,
        [existing.locationId]
      )
      if (openShift) {
        throw new Error('OPEN_SHIFT_AT_CURRENT_LOCATION')
      }
    }

    // A main POS claims the location on the server first: only one main
    // (one local database) per location. Throws MAIN_ALREADY_ASSIGNED:{json}
    // or MAIN_CLAIM_OFFLINE, leaving the local location unchanged.
    if (isMainRole()) {
      await MainDeviceService.claim(mainIdentity(existing), locationId)
    }

    const updated = {
      ...existing,
      locationId,
      version: nextVersion(existing.version),
      updatedAt: now()
    }

    this.upsert(updated)
    addToOutbox('device', 'UPDATE', toSyncPayload(updated, ['locationId']))

    return updated
  }

  async setBusiness(businessId) {
    const existing = this.getSelf()

    if (existing.businessId && existing.businessId !== businessId) {
      throw new Error('Device already assigned to a business')
    }

    const updated = {
      ...existing,
      businessId,
      version: nextVersion(existing.version),
      updatedAt: now()
    }

    this.upsert(updated)
    addToOutbox('device', 'UPDATE', toSyncPayload(updated, ['businessId']))

    return updated
  }

  async ping() {
    const existing = this.getSelf()

    db.prepare(
      `
      UPDATE device
      SET lastSeenAt = ?, updatedAt = ?
      WHERE id = ?
    `
    ).run(now(), now(), existing.id)
  }

  getUpdatedSince(since) {
    const existing = this.getSelf()

    return db.all(
      `
      SELECT *
      FROM device
      WHERE id = ?
        AND updatedAt > ?
      ORDER BY updatedAt ASC
    `,
      [existing.id, since]
    )
  }

  getAll() {
    throw new Error('Not allowed: device is self-only')
  }

  getById() {
    throw new Error('Not allowed: use getSelf()')
  }

  create() {
    throw new Error('Not allowed: device is created by main process')
  }

  delete() {
    throw new Error('Not allowed: device cannot be deleted')
  }
}
