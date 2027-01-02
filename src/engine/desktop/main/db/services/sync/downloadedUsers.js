// COPY of mmPosApp/src/main/db/services/sync/downloadedUsers.js (npm run engine). Do not edit here.
import { db } from '../../../../../platform/database.js'
import bcrypt from '../../../../../platform/bcrypt.js'
import { DEFAULT_PIN } from '../user/roles.js'
import { USER_ROLES } from '../maintenance/rebuilds.js'
import { quoteIdent } from './localRows.js'

const ADMIN_ROLES = new Set(['ADMIN', 'SUPER_ADMIN'])

// A PIN or card set here that the server has not received yet.
function hasUnsentCredential(userId, column) {
  return Boolean(
    db.get(
      `SELECT 1 FROM outbox WHERE id = ? AND processedAt IS NULL AND json_type(payload, ?) IS NOT NULL`,
      [`user-credential:${userId}`, `$.${column}`]
    )
  )
}

export function reconcileDownloadedUsers(rows = [], credentialTimes = []) {
  const timesById = new Map(credentialTimes.map((times) => [times.id, times]))
  const userColumns = new Set(db.all(`PRAGMA table_info("user")`).map((col) => col.name))
  const credentialColumns = ['pinHash', 'rfidCode'].filter((column) => userColumns.has(column))
  const selectColumns = ['id', ...credentialColumns].map(quoteIdent).join(', ')
  const selectLocalUser = (where, params) =>
    db.get(`SELECT ${selectColumns} FROM "user" WHERE ${where} LIMIT 1`, params)

  // The user table refuses a role this version does not know, which would roll back the whole staff download.
  const known = rows.filter((row) => {
    if (!row.role || USER_ROLES.includes(row.role)) return true
    console.warn(`Skipped a user with an unknown role: ${row.role}`)
    return false
  })

  return known.map((row) => {
    const email = String(row.email || '')
      .trim()
      .toLowerCase()
    if (!email) return row

    const localById = row.id ? selectLocalUser('id = ?', [row.id]) : null
    const localByEmail = selectLocalUser('lower(email) = ?', [email])

    const localCredentialSource = localById ?? localByEmail
    const isAdmin = ADMIN_ROLES.has(row.role)
    const localPinHash = localCredentialSource?.pinHash
    const times = timesById.get(row.id)
    // The newest one counts: the one waiting to be sent from here, then the one the server has a time for.
    const newest = (column, stamp, otherwise) => {
      const localId = localCredentialSource?.id
      if (localId && hasUnsentCredential(localId, column)) return localCredentialSource[column]
      return times?.[stamp] ? (row[column] ?? null) : otherwise
    }
    // Without a time the PIN they chose on another till replaces the default one here. Anything else set here stays.
    const choseElsewhere =
      isAdmin &&
      localPinHash &&
      row.pinHash &&
      localPinHash !== row.pinHash &&
      bcrypt.compareSync(DEFAULT_PIN, localPinHash)
    const pinHash =
      newest(
        'pinHash',
        'pinUpdatedAt',
        (choseElsewhere ? row.pinHash : localPinHash) ?? row.pinHash ?? null
      ) ?? (isAdmin ? bcrypt.hashSync(DEFAULT_PIN, 10) : null)
    const rfidCode = newest(
      'rfidCode',
      'rfidUpdatedAt',
      localCredentialSource?.rfidCode ?? row.rfidCode ?? null
    )

    // A card that moved to another person cannot be on two rows.
    if (rfidCode && credentialColumns.includes('rfidCode')) {
      db.run(`UPDATE "user" SET rfidCode = NULL WHERE rfidCode = ? AND id != ?`, [rfidCode, row.id])
    }

    const reconciled = { ...row, pinHash, rfidCode }

    if (localByEmail?.id && localByEmail.id !== row.id) {
      db.run(`DELETE FROM "user" WHERE id = ?`, [localByEmail.id])
    }

    return reconciled
  })
}

export function pruneUsersMissingFromFullDownload(rows = []) {
  const remoteIds = rows.map((row) => row.id).filter(Boolean)
  const remoteEmails = rows
    .map((row) =>
      String(row.email || '')
        .trim()
        .toLowerCase()
    )
    .filter(Boolean)

  const remoteIdPlaceholders = remoteIds.map(() => '?').join(',')
  const remoteEmailPlaceholders = remoteEmails.map(() => '?').join(',')

  const keepConditions = []
  const params = []

  if (remoteIds.length) {
    keepConditions.push(`id IN (${remoteIdPlaceholders})`)
    params.push(...remoteIds)
  }

  if (remoteEmails.length) {
    keepConditions.push(`lower(email) IN (${remoteEmailPlaceholders})`)
    params.push(...remoteEmails)
  }

  const keepClause = keepConditions.length ? `AND NOT (${keepConditions.join(' OR ')})` : ''

  db.run(
    `
    DELETE FROM "user"
    WHERE NOT EXISTS (
      SELECT 1
      FROM outbox
      WHERE outbox.tableName IN ('user', 'User')
        AND (
          outbox.id = 'user:' || "user".id
          OR (json_valid(outbox.payload) AND json_extract(outbox.payload, '$.id') = "user".id)
        )
    )
    ${keepClause}
    `,
    params
  )
}
