// COPY of mmPosApp/src/main/db/services/user/userRows.js (npm run engine). Do not edit here.
import { now, toDbBool } from '../serviceUtils.js'
import { rowWriter } from '../rowWriter.js'

export function normalizeEmail(email) {
  return email?.toLowerCase().trim() ?? null
}

function normalizeTimestamp(value) {
  if (!value) return now()
  if (value instanceof Date) return value.toISOString()
  return String(value)
}

export function normalizeUser(user = {}) {
  return {
    ...user,
    email: normalizeEmail(user.email),
    phone: user.phone?.trim() ?? null,
    phonePrefix: user.phonePrefix?.trim() ?? null,
    passwordHash: user.passwordHash ?? null,
    pinHash: user.pinHash ?? null,
    rfidCode: user.rfidCode?.trim() || null,
    businessId: user.businessId ?? null,
    locationId: user.locationId ?? null,
    twoFactorEnabled: toDbBool(user.twoFactorEnabled, 0),
    isActive: toDbBool(user.isActive, 1),
    validated: toDbBool(user.validated, 0),
    version: user.version ?? 1,
    deviceId: user.deviceId ?? null,
    deletedAt: user.deletedAt ?? null,
    createdAt: normalizeTimestamp(user.createdAt),
    updatedAt: normalizeTimestamp(user.updatedAt)
  }
}

const USER_COLUMNS = [
  'id',
  'name',
  'lastName',
  'email',
  'phone',
  'phonePrefix',
  'passwordHash',
  'pinHash',
  'rfidCode',
  'role',
  'twoFactorEnabled',
  'twoFactorMethod',
  'twoFactorSecret',
  'businessId',
  'locationId',
  'isActive',
  'validated',
  'version',
  'deviceId',
  'deletedAt',
  'createdAt',
  'updatedAt'
]

// A card is given and taken away here on the till (setRfid, removeRfid), never by saving the person again.
export const userRows = rowWriter(
  '"user"',
  (user) => {
    const row = normalizeUser(user)
    return Object.fromEntries(USER_COLUMNS.map((column) => [column, row[column]]))
  },
  { keep: ['id', 'createdAt', 'rfidCode'] }
)
