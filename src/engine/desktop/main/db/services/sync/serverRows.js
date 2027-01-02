// COPY of mmPosApp/src/main/db/services/sync/serverRows.js (npm run engine). Do not edit here.
import { db } from '../../../../../platform/database.js'
import { isPlaceholderName, isPlaceholderType } from '../../../../shared/devicePlaceholders.js'

// What some rows bring inside that is not a column of theirs.
const NESTED = {
  item: ['variations', 'modifiers', 'recipes', 'inventoryItems', 'category'],
  shift: ['cashSession', 'user', 'orders'],
  order: [
    'items',
    'orderItems',
    'payments',
    'user',
    'location',
    'shift',
    'table',
    'restaurantTable'
  ]
}

/** This device keeps the id, the name and the type it already has here. */
function keepDeviceIdentity(normalized) {
  const localDevice = db.get(
    `SELECT id, name, type FROM device WHERE deviceIdentifier = ? LIMIT 1`,
    [normalized.deviceIdentifier]
  )

  if (localDevice && localDevice.id !== normalized.id) {
    const remoteId = normalized.id
    normalized.id = localDevice.id
    normalized.deviceId = normalized.deviceId ?? remoteId
  }

  // The backend names/types a device it first met through a partial
  // update "Device <id>" / "UNKNOWN". Never let those placeholders
  // replace what this POS already has.
  if (localDevice) {
    if (isPlaceholderType(normalized.type) && !isPlaceholderType(localDevice.type)) {
      normalized.type = localDevice.type
    }
    if (
      isPlaceholderName(normalized.name, normalized.deviceIdentifier) &&
      !isPlaceholderName(localDevice.name, normalized.deviceIdentifier)
    ) {
      normalized.name = localDevice.name
    }
  }
}

/** A downloaded row as its local table keeps it. */
export function toLocalRow(table, row) {
  const normalized = { ...row }

  // Flatten nested relation objects to FK IDs
  if (normalized.business && typeof normalized.business === 'object') {
    normalized.businessId = normalized.business.id
    delete normalized.business
  }
  if (normalized.location && typeof normalized.location === 'object') {
    normalized.locationId = normalized.location.id
    delete normalized.location
  }

  if (table === 'user') {
    delete normalized.language
  }

  if (table === 'device' && normalized.deviceIdentifier) keepDeviceIdentity(normalized)

  // Nested data is written apart, to its own tables.
  for (const nested of NESTED[table] ?? []) delete normalized[nested]

  return normalized
}

/** Only this device's own row: the others of the business are not kept here. */
export function ownDeviceRow(rows) {
  const self = db.get(`
    SELECT id, deviceId, deviceIdentifier
    FROM device
    ORDER BY
      CASE WHEN id = deviceIdentifier THEN 0 ELSE 1 END,
      createdAt ASC
    LIMIT 1
  `)
  if (!self) return []
  return rows.filter(
    (row) =>
      row.id === self.id ||
      row.id === self.deviceId ||
      row.deviceIdentifier === self.deviceIdentifier
  )
}
